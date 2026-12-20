// Starts, stops and restarts `antt lsp`, and tells the user once when that fails.
import { type ChildProcess, spawn } from 'node:child_process';
import { homedir } from 'node:os';
import * as vscode from 'vscode';
import {
  CloseAction,
  type CloseHandlerResult,
  ErrorAction,
  HoverRequest,
  LanguageClient,
  MarkupContent,
  RevealOutputChannelOn,
  State,
} from 'vscode-languageclient/node';
import { type Resolution, isExecutableFile, resolveAntt } from './resolveAntt';

const START_TIMEOUT_MS = 30_000;
const STOP_TIMEOUT_MS = 2_000;
/** A server that ends this often within this time is left alone. */
const MAX_ENDS = 4;
const ENDS_WITHIN_MS = 3 * 60_000;

const SET_UP = 'Set Up AnTT';
const OPEN_SETTINGS = 'Open Settings';
const SHOW_OUTPUT = 'Show Output';
const TURN_OFF = 'Turn Off Server';

export type Status = 'stopped' | 'starting' | 'running' | 'missing' | 'failed';

/** The library shows a notification for each failure. This class logs them, and we show one. */
class QuietClient extends LanguageClient {
  override error(message: string, data?: unknown): void {
    super.error(message, data, false);
  }

  override warn(message: string, data?: unknown): void {
    super.warn(message, data, false);
  }

  override info(message: string, data?: unknown): void {
    super.info(message, data, false);
  }
}

export class AnttServer implements vscode.Disposable {
  private client: QuietClient | undefined;
  private process: ChildProcess | undefined;
  /** Each start and stop waits for the one before it. */
  private queue: Promise<void> = Promise.resolve();
  private current: Status = 'stopped';
  /** The failures that the user has been told of, so that none is told twice. */
  private readonly told = new Set<string>();
  private readonly checked = new Set<string>();

  /** Called after each change of the status. */
  onStatus: () => void = () => undefined;

  /** Every message shown, for the tests. */
  readonly messages: string[] = [];

  constructor(private readonly output: vscode.LogOutputChannel) {}

  get status(): Status {
    return this.current;
  }

  private become(status: Status): void {
    this.current = status;
    this.onStatus();
  }

  /** The `antt` that the settings name, if it is there. */
  executable(): string | undefined {
    const found = this.find(vscode.workspace.getConfiguration('rattle').get<string>('anttPath', 'antt'));
    return found.kind === 'found' ? found.file : undefined;
  }

  /** Whether this server has checked the file, so that no goals means that none are left. */
  hasChecked(uri: vscode.Uri): boolean {
    return this.current === 'running' && this.checked.has(uri.toString());
  }

  /** Starts the server if it should run and doesn't. A failed one waits for a restart. */
  ensureStarted(): Promise<void> {
    return this.enqueue(async () => {
      if (this.current === 'stopped') {
        await this.start(false);
      }
    });
  }

  /** For a changed setting. It starts a server only if one was wanted before, or is now. */
  async reconfigure(isWanted: boolean): Promise<void> {
    if (isWanted || this.current !== 'stopped') {
      await this.restart(false);
    }
  }

  /** `isAsked` says that the user asked, who then hears of a failure again. */
  restart(isAsked: boolean): Promise<void> {
    if (isAsked) {
      this.told.clear();
    }
    // A server that never answers would hold up the queue.
    if (this.current === 'starting') {
      this.process?.kill();
    }
    return this.enqueue(async () => {
      await this.stop();
      await this.start(isAsked);
    });
  }

  /** What is in scope at a hole, a line for each thing, as the server's hover has it. */
  async scopeAt(document: vscode.TextDocument, position: vscode.Position): Promise<string[] | undefined> {
    const { client } = this;
    if (!client || this.current !== 'running') {
      return undefined;
    }
    try {
      const { code2ProtocolConverter: to } = client;
      const found = await client.sendRequest(HoverRequest.type, {
        textDocument: to.asTextDocumentIdentifier(document),
        position: to.asPosition(position),
      });
      const text = found && MarkupContent.is(found.contents) ? found.contents.value : '';
      return /\n\ncontext:\n```antt\n([^]*?)\n```/.exec(text)?.[1]?.split('\n');
    } catch (error) {
      this.output.debug(`No scope: ${describe(error)}`);
      return undefined;
    }
  }

  dispose(): Promise<void> {
    if (this.current === 'starting') {
      this.process?.kill();
    }
    return this.enqueue(() => this.stop());
  }

  private enqueue(step: () => Promise<void>): Promise<void> {
    this.queue = this.queue.then(step).catch((error: unknown) => {
      this.output.error(`Unexpected failure: ${describe(error)}`);
    });
    return this.queue;
  }

  private async start(isAsked: boolean): Promise<void> {
    const settings = vscode.workspace.getConfiguration('rattle');
    if (!settings.get<boolean>('enableLsp', true)) {
      this.refuse('The AnTT language server is off. Turn on `rattle.enableLsp` to use it.', isAsked);
      return;
    }
    if (!vscode.workspace.isTrusted) {
      this.refuse('The AnTT language server starts only in a trusted workspace.', isAsked);
      return;
    }

    const setting = settings.get<string>('anttPath', 'antt');
    const found = this.find(setting);
    if (found.kind === 'missing') {
      this.become('missing');
      this.output.warn(`No language server: ${found.reason}.`);
      this.tell(
        `missing ${setting}`,
        `AnTT's language server is not running: ${found.reason}. Highlighting and snippets still work. ` +
          'To get diagnostics, hover and goals, set up AnTT, or set `rattle.anttPath` to an `antt` executable.',
        [SET_UP, OPEN_SETTINGS, TURN_OFF],
      );
      return;
    }

    this.become('starting');
    this.output.info(`Starting ${found.file} lsp`);
    const client = this.createClient(found.file);
    this.client = client;
    let timer: NodeJS.Timeout | undefined;
    try {
      const tooLate = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`no answer within ${START_TIMEOUT_MS / 1000} seconds`));
        }, START_TIMEOUT_MS);
      });
      await Promise.race([client.start(), tooLate]);
      this.become('running');
      const info = client.initializeResult?.serverInfo;
      this.output.info(`Connected to ${info ? `${info.name} ${info.version ?? ''}`.trim() : 'the server'}`);
    } catch (error) {
      await this.giveUp(found.file, describe(error));
    } finally {
      clearTimeout(timer);
    }
  }

  private refuse(reason: string, isAsked: boolean): void {
    this.output.info(reason);
    if (isAsked) {
      void vscode.window.showInformationMessage(reason);
    }
  }

  private find(setting: string): Resolution {
    return resolveAntt(setting, {
      platform: process.platform,
      home: homedir(),
      searchPath: process.env['PATH'] ?? '',
      folder: workspaceFolder(),
      isExecutable: isExecutableFile,
    });
  }

  private createClient(file: string): QuietClient {
    let ends: number[] = [];
    const client: QuietClient = new QuietClient('rattle', 'AnTT Language Server', () => this.spawn(file), {
      documentSelector: [{ scheme: 'file', language: 'antt' }],
      outputChannel: this.output,
      revealOutputChannelOn: RevealOutputChannelOn.Never,
      initializationFailedHandler: () => false,
      middleware: {
        handleDiagnostics: (uri, diagnostics, next) => {
          this.checked.add(uri.toString());
          next(uri, diagnostics);
        },
      },
      errorHandler: {
        error: () => ({ action: ErrorAction.Continue, handled: true }),
        closed: (): CloseHandlerResult => {
          const now = Date.now();
          ends = [...ends.filter((it) => now - it < ENDS_WITHIN_MS), now];
          // One that never came up, or that we have let go, is not to come back by itself.
          if (this.current === 'starting' || this.client !== client) {
            return { action: CloseAction.DoNotRestart, handled: true };
          }
          if (ends.length < MAX_ENDS) {
            return { action: CloseAction.Restart, handled: true };
          }
          this.reportEnd(file);
          return { action: CloseAction.DoNotRestart, handled: true };
        },
      },
    });
    client.onDidChangeState(({ newState }) => {
      // The library restarted it by itself, and that failed.
      if (newState === State.StartFailed && this.client === client && this.current === 'running') {
        this.reportEnd(file);
      }
    });
    return client;
  }

  private reportEnd(file: string): void {
    this.become('failed');
    this.tell(
      `ended ${file}`,
      "AnTT's language server keeps ending and is now off. Highlighting and snippets still work. " +
        'Run "Rattle: Restart Language Server" to try again.',
      [SHOW_OUTPUT],
    );
  }

  /** It rejects if the process can't start, instead of raising an `error` event that nobody hears. */
  private spawn(file: string): Promise<ChildProcess> {
    return new Promise((resolve, reject) => {
      const child = spawn(file, ['lsp'], { cwd: workspaceFolder() ?? homedir(), windowsHide: true });
      this.process = child;
      child.once('spawn', () => resolve(child));
      child.on('error', (error) => {
        this.output.error(`${file}: ${error.message}`);
        reject(error);
      });
      // Writing to a process that has just ended raises this on the pipe.
      child.stdin.on('error', (error) => this.output.debug(`stdin: ${error.message}`));
      child.once('exit', (code, signal) => {
        this.output.info(`The server ended (${signal ?? `exit code ${code}`}).`);
      });
    });
  }

  private async giveUp(file: string, reason: string): Promise<void> {
    this.output.error(`The language server did not start: ${reason}`);
    await this.stop();
    this.become('failed');
    this.tell(
      `failed ${file}`,
      `\`${file} lsp\` did not start as a language server. Highlighting and snippets still work. ` +
        'See the output for the reason.',
      [SHOW_OUTPUT, OPEN_SETTINGS],
    );
  }

  private async stop(): Promise<void> {
    const { client, process: child } = this;
    this.client = undefined;
    this.process = undefined;
    this.checked.clear();
    this.become('stopped');
    try {
      await client?.dispose(STOP_TIMEOUT_MS);
    } catch (error) {
      // It refuses to stop what never came up.
      this.output.debug(`While stopping: ${describe(error)}`);
    }
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill();
    }
  }

  /** Doesn't wait for the answer, which may never come. */
  private tell(key: string, message: string, actions: string[]): void {
    if (this.told.has(key)) {
      return;
    }
    this.told.add(key);
    this.messages.push(message);
    vscode.window.showWarningMessage(message, ...actions).then(
      async (choice) => {
        if (choice === SET_UP) {
          await vscode.commands.executeCommand('pitviper.setUpAntt');
        } else if (choice === OPEN_SETTINGS) {
          // In WSL or over SSH, VS Code ignores this setting among the user's local ones.
          const place = vscode.env.remoteName ? 'openRemoteSettings' : 'openSettings';
          await vscode.commands.executeCommand(`workbench.action.${place}`, { query: 'rattle.anttPath' });
        } else if (choice === SHOW_OUTPUT) {
          this.output.show(true);
        } else if (choice === TURN_OFF) {
          await vscode.workspace
            .getConfiguration('rattle')
            .update('enableLsp', false, vscode.ConfigurationTarget.Global);
        }
      },
    ).then(undefined, (error: unknown) => this.output.error(describe(error)));
  }
}

function workspaceFolder(): string | undefined {
  return vscode.workspace.workspaceFolders?.find((it) => it.uri.scheme === 'file')?.uri.fsPath;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
