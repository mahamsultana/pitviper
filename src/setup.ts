// "Set Up AnTT": downloads a built `antt`, or builds it from Rattle's repository in a terminal that
// the user sees. It says first what it will do, and then points rattle.anttPath at the result.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { downloadedAntt, installAntt, RELEASE, type Release } from './antt';

export const FOLDER = '.pitviper';
const REPOSITORY = 'https://github.com/anthropics/rattle';
const TASK = 'pitviper.setup';
const WSL = 'ms-vscode-remote.remote-wsl';
const DOWNLOAD = 'Download AnTT';
const BUILD = 'Build From Source';

/** The system that the download is for. */
const canDownload = process.platform === 'linux' && process.arch === 'x64';

export const builtAntt = (home: string): string =>
  path.join(home, FOLDER, 'rattle', 'antt', 'target', 'release', 'antt');

export async function setUpAntt(context: vscode.ExtensionContext): Promise<void> {
  if (process.platform === 'win32') {
    await offerWsl();
    return;
  }
  if (!vscode.workspace.isTrusted) {
    void vscode.window.showWarningMessage('Trust this workspace first. Setting up AnTT runs programs.');
    return;
  }
  const there = [downloadedAntt(path.join(homedir(), FOLDER)), builtAntt(homedir())].find((it) => existsSync(it));
  if (there !== undefined) {
    const use = 'Use It';
    const again = 'Set Up Again';
    const choice = await vscode.window.showInformationMessage(`AnTT is already at ${there}.`, use, again);
    if (choice === use) {
      await useAntt(there);
      sayReady();
    }
    if (choice !== again) {
      return;
    }
  }
  const way = await askHow();
  if (way === DOWNLOAD) {
    await downloadAntt();
  } else if (way === BUILD) {
    await buildAntt(context);
  }
}

/** Downloads AnTT and uses it. It says whether that went well. */
export async function downloadAntt(
  release: Release = RELEASE,
  folder = path.join(homedir(), FOLDER),
): Promise<boolean> {
  const stop = new AbortController();
  try {
    const antt = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Downloading AnTT', cancellable: true },
      async (progress, token) => {
        token.onCancellationRequested(() => stop.abort());
        let shown = 0;
        return installAntt(
          release,
          folder,
          (bytes, total) => {
            const percent = total ? Math.floor((100 * bytes) / total) : 0;
            if (percent > shown) {
              const message = percent < 100 ? `${percent}%` : 'unpacking';
              progress.report({ increment: percent - shown, message });
              shown = percent;
            }
          },
          stop.signal,
        );
      },
    );
    await useAntt(antt);
    sayReady();
    return true;
  } catch (error) {
    if (!stop.signal.aborted) {
      const reason = error instanceof Error ? error.message : String(error);
      const cause = error instanceof Error && error.cause instanceof Error ? ` (${error.cause.message})` : '';
      void vscode.window.showErrorMessage(`AnTT was not downloaded: ${reason}${cause}. You can run "Rattle: Set Up AnTT" again.`);
    }
    return false;
  }
}

/** Runs the script in a terminal, and uses what it built. It says whether that went well. */
export async function buildAntt(context: vscode.ExtensionContext): Promise<boolean> {
  const built = builtAntt(homedir());
  const script = path.join(context.extensionPath, 'resources', 'setup-antt.sh');
  const task = new vscode.Task(
    { type: TASK },
    vscode.TaskScope.Global,
    'Set Up AnTT',
    'Pitviper',
    new vscode.ProcessExecution('bash', [script, path.join(homedir(), FOLDER)]),
  );
  task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, clear: true };
  const code = await runTask(task);
  if (code === 0 && existsSync(built)) {
    await useAntt(built);
    sayReady();
    return true;
  }
  void vscode.window.showErrorMessage('AnTT was not built. The terminal says why. You can run the command again.');
  return false;
}

/** The exit code, or nothing if the terminal was closed. */
function runTask(task: vscode.Task): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    // First the listeners: a task can end before `executeTask` says that it has started.
    const isOurs = (it: vscode.TaskExecution): boolean => it.task.definition.type === TASK;
    const listeners = vscode.Disposable.from(
      vscode.tasks.onDidEndTaskProcess((event) => isOurs(event.execution) && finish(event.exitCode)),
      // A program that can't start has no process, so this alone comes.
      vscode.tasks.onDidEndTask((event) => isOurs(event.execution) && setTimeout(finish, 1000)),
    );
    const finish = (code?: number): void => {
      listeners.dispose();
      resolve(code);
    };
    vscode.tasks.executeTask(task).then(undefined, (error: unknown) => {
      listeners.dispose();
      reject(error instanceof Error ? error : new Error(String(error)));
    });
  });
}

async function askHow(): Promise<string | undefined> {
  const building =
    `${canDownload ? 'Or build it yourself. That' : 'This'} downloads ${REPOSITORY} and builds it in ~/${FOLDER}, which takes ` +
    '15 to 30 minutes, 9 GB of memory and 3 GB of disk space. You need git, curl and a C compiler. ' +
    'If rustup is missing, Rust is installed in that folder too, and nowhere else.';
  const detail = canDownload
    ? `The download is about 24 MB. It was built from Anthropic's public source on GitHub's servers, and Pitviper checks that the file is the one published there. It is no official build. It goes into ~/${FOLDER}.\n\n${building}`
    : `${building}\n\nAnTT's authors have tested it on x86-64 Linux only. On this system the build may fail.`;
  return vscode.window.showInformationMessage(
    'Set up AnTT?',
    { modal: true, detail: `${detail}\n\nTo undo it, delete ~/${FOLDER}.` },
    ...(canDownload ? [DOWNLOAD] : []),
    BUILD,
  );
}

async function useAntt(file: string): Promise<void> {
  const settings = vscode.workspace.getConfiguration('rattle');
  if (settings.get('anttPath') === file) {
    // Nothing changes, so nothing would start the new one.
    await vscode.commands.executeCommand('pitviper.restartServer');
  } else {
    await settings.update('anttPath', file, vscode.ConfigurationTarget.Global);
  }
}

/** Doesn't wait for the answer, which may never come. */
function sayReady(): void {
  const start = 'Start Tutorial';
  void vscode.window.showInformationMessage('AnTT is ready. New to it? Try six small proofs.', start).then((choice) => {
    if (choice === start) {
      void vscode.commands.executeCommand('pitviper.startTutorial');
    }
  });
}

async function offerWsl(): Promise<void> {
  const isThere = vscode.extensions.getExtension(WSL) !== undefined;
  const action = isThere ? 'Open a WSL Window' : 'Get the WSL Extension';
  const choice = await vscode.window.showInformationMessage(
    'AnTT needs Linux. On Windows it runs in WSL.',
    {
      modal: true,
      detail:
        'Open a VS Code window in WSL, install this extension there, and run "Rattle: Set Up AnTT" again. ' +
        'If you have no WSL yet, run "wsl --install" in a terminal first.',
    },
    action,
  );
  if (choice === action) {
    await (isThere
      ? vscode.commands.executeCommand('remote-wsl.connectInNewWindow')
      : vscode.commands.executeCommand('workbench.extensions.search', `@id:${WSL}`));
  }
}
