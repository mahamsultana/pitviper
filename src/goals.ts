// The goals panel: what is left to prove at the cursor, and the list of the file's goals. All of it
// comes from `antt lsp`: the goals from its diagnostics, and what is in scope from its hover.
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import type { AnttServer, Status } from './server';

export interface Goal {
  readonly line: number;
  readonly character: number;
  /** The hole as it is written, such as `?rest`. */
  readonly hole: string;
  /** The goal behind `⊢`, and then what the server adds, such as why a candidate doesn't fit. */
  readonly lines: readonly string[];
  /** What is in scope. It is asked for only at the cursor. */
  readonly scope: readonly string[] | undefined;
}

export interface GoalsState {
  readonly file: string | undefined;
  readonly status: Status;
  readonly goals: readonly Goal[];
  /** The goals on the cursor's line, or else none. */
  readonly here: readonly number[];
  readonly errors: number;
}

export class GoalsPanel implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private document: vscode.TextDocument | undefined;
  private timer: NodeJS.Timeout | undefined;
  /** The scopes that the server gave for this version of the document, by position. */
  private scopes = { version: -1, uri: '', found: new Map<string, readonly string[]>() };
  private readonly subscriptions: vscode.Disposable[];

  constructor(private readonly server: AnttServer) {
    this.document = anttDocument(vscode.window.activeTextEditor);
    this.subscriptions = [
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        // The panel itself, too, is no text editor. Then the last file stays.
        this.document = anttDocument(editor) ?? this.document;
        this.refresh();
      }),
      vscode.window.onDidChangeTextEditorSelection(() => this.refresh()),
      vscode.languages.onDidChangeDiagnostics(() => this.refresh()),
      vscode.workspace.onDidCloseTextDocument((closed) => {
        if (closed === this.document) {
          this.document = undefined;
          this.refresh();
        }
      }),
    ];
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.panel?.dispose();
    this.subscriptions.forEach((it) => it.dispose());
  }

  show(): void {
    this.document = anttDocument(vscode.window.activeTextEditor) ?? this.document;
    if (this.panel) {
      this.panel.reveal(undefined, true);
      this.refresh();
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      'pitviper.goals',
      'AnTT Goals',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      { enableScripts: true, localResourceRoots: [] },
    );
    this.panel = panel;
    panel.onDidDispose(() => (this.panel = undefined));
    panel.webview.onDidReceiveMessage((message: unknown) => {
      if (message === 'ready') {
        this.refresh();
      } else if (message === 'setup') {
        void vscode.commands.executeCommand('pitviper.setUpAntt');
      } else if (typeof message === 'number') {
        void this.reveal(message);
      }
    });
    panel.webview.html = page();
  }

  state(): GoalsState {
    const { document } = this;
    const all = document ? vscode.languages.getDiagnostics(document.uri) : [];
    const goals = all
      .filter((it) => it.source === 'antt' && it.code === 'Goal')
      .sort((a, b) => a.range.start.compareTo(b.range.start));
    const editor = vscode.window.visibleTextEditors.find((it) => it.document === document);
    const line = editor?.selection.active.line;
    return {
      file: document && vscode.workspace.asRelativePath(document.uri),
      status: this.server.status,
      goals: goals.map(({ range, message }) => ({
        line: range.start.line,
        character: range.start.character,
        hole: document?.getText(range) ?? '',
        lines: message.split('\n'),
        scope: this.scopesNow()?.get(key(range.start)),
      })),
      here: goals.flatMap(({ range }, index) =>
        line !== undefined && range.start.line <= line && line <= range.end.line ? [index] : [],
      ),
      errors: all.filter((it) => it.severity === vscode.DiagnosticSeverity.Error).length,
    };
  }

  /** Later, and once for changes that come together. */
  refresh(): void {
    clearTimeout(this.timer);
    if (this.panel) {
      this.timer = setTimeout(() => void this.update(), 50);
    }
  }

  private async update(): Promise<void> {
    const { document } = this;
    const state = this.state();
    void this.panel?.webview.postMessage(state);
    const asked = state.here.flatMap((index) => state.goals[index] ?? []).filter((it) => !it.scope);
    if (!document || asked.length === 0) {
      return;
    }
    const { version } = document;
    const answers = await Promise.all(
      asked.map(async (it) => {
        const position = new vscode.Position(it.line, it.character);
        return [key(position), await this.server.scopeAt(document, position)] as const;
      }),
    );
    if (document !== this.document || document.version !== version) {
      return; // The change asks again.
    }
    const uri = document.uri.toString();
    if (this.scopes.version !== version || this.scopes.uri !== uri) {
      this.scopes = { version, uri, found: new Map() };
    }
    answers.forEach(([at, scope]) => scope && this.scopes.found.set(at, scope));
    void this.panel?.webview.postMessage(this.state());
  }

  private scopesNow(): ReadonlyMap<string, readonly string[]> | undefined {
    const { version, uri, found } = this.scopes;
    const isNow = this.document?.version === version && this.document.uri.toString() === uri;
    return isNow ? found : undefined;
  }

  private async reveal(index: number): Promise<void> {
    const goal = this.state().goals[index];
    if (!goal || !this.document) {
      return;
    }
    const at = new vscode.Position(goal.line, goal.character);
    const beside = vscode.window.visibleTextEditors.find((it) => it.document === this.document);
    await vscode.window.showTextDocument(this.document, {
      selection: new vscode.Range(at, at),
      viewColumn: beside?.viewColumn ?? vscode.ViewColumn.One,
    });
  }
}

const key = (at: vscode.Position): string => `${at.line}:${at.character}`;

function anttDocument(editor: vscode.TextEditor | undefined): vscode.TextDocument | undefined {
  return editor?.document.languageId === 'antt' ? editor.document : undefined;
}

function page(): string {
  const nonce = randomBytes(16).toString('hex');
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<title>AnTT Goals</title>
<style nonce="${nonce}">
  body { padding: 8px 14px; }
  h2 { font-size: 1em; font-weight: 600; margin: 14px 0 6px; }
  pre { font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  .goal { border-left: 3px solid var(--vscode-textLink-foreground); padding: 4px 0 4px 10px; margin-bottom: 12px; }
  .target { color: var(--vscode-textLink-foreground); font-weight: 600; }
  .note, .quiet { color: var(--vscode-descriptionForeground); }
  button.row { display: block; width: 100%; text-align: left; background: none; border: 0; padding: 4px 6px; color: var(--vscode-foreground); font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  button.row:hover, button.row.here { background: var(--vscode-list-hoverBackground); }
  button:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  button.main { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: 0; padding: 6px 12px; cursor: pointer; }
</style>
</head>
<body>
<main id="main" aria-live="polite"></main>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const main = document.getElementById('main');
  const make = (tag, className, text) => {
    const made = document.createElement(tag);
    if (className) made.className = className;
    if (text !== undefined) made.textContent = text;
    return made;
  };
  const target = (goal) => goal.lines.find((it) => it.trimStart().startsWith('⊢'))?.trim() ?? goal.lines[0];
  const block = (goal) => {
    const made = make('div', 'goal');
    made.append(make('div', 'quiet', goal.hole + '  line ' + (goal.line + 1)));
    const text = make('pre');
    for (const line of goal.scope ?? []) {
      text.append(make('span', '', line + '\\n'));
    }
    let seen = false;
    for (const line of goal.lines) {
      const isTarget = line.trimStart().startsWith('⊢');
      seen ||= isTarget;
      text.append(make('span', isTarget ? 'target' : seen ? 'note' : '', line + '\\n'));
    }
    made.append(text);
    return made;
  };
  addEventListener('message', ({ data }) => {
    const { file, status, goals, here, errors } = data;
    main.replaceChildren();
    if (!file) {
      main.append(make('p', 'quiet', 'Open an .antt file to see its goals.'));
      return;
    }
    if (status !== 'running') {
      const words = { starting: 'The language server is starting.', stopped: 'The language server is off.' };
      main.append(make('p', '', words[status] ?? 'Goals come from AnTT, which is not running.'));
      if (status === 'missing') {
        const button = make('button', 'main', 'Set Up AnTT');
        button.onclick = () => vscode.postMessage('setup');
        main.append(button);
      }
      return;
    }
    if (here.length > 0) {
      main.append(make('h2', '', here.length > 1 ? 'Goals at the cursor' : 'Goal at the cursor'));
      here.forEach((index) => main.append(block(goals[index])));
    }
    const left = goals.length === 0 ? 'No goals' : goals.length === 1 ? '1 goal' : goals.length + ' goals';
    main.append(make('h2', '', left + ' in ' + file));
    goals.forEach((goal, index) => {
      const row = make('button', here.includes(index) ? 'row here' : 'row', goal.line + 1 + '  ' + target(goal));
      row.onclick = () => vscode.postMessage(index);
      main.append(row);
    });
    if (errors > 0) {
      main.append(make('p', 'quiet', errors === 1 ? '1 error in this file.' : errors + ' errors in this file.'));
    }
  });
  vscode.postMessage('ready');
</script>
</body>
</html>`;
}
