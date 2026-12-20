import * as vscode from 'vscode';
import type { Release } from './antt';
import { GoalsPanel, type GoalsState } from './goals';
import { registerOutline } from './outline';
import { AnttServer, type Status } from './server';
import { buildAntt, downloadAntt, setUpAntt } from './setup';
import { registerSymbolInput } from './symbolInput';
import { startTutorial } from './tutorial';

/** What the integration tests see. It is no interface for other extensions. */
export interface TestApi {
  readonly status: () => Status;
  readonly messages: () => readonly string[];
  readonly goals: () => GoalsState;
  readonly goalCount: () => string | undefined;
  readonly buildAntt: () => Promise<boolean>;
  readonly downloadAntt: (release?: Release, folder?: string) => Promise<boolean>;
  readonly startTutorial: (folder: string) => Promise<void>;
}

let server: AnttServer | undefined;

export function activate(context: vscode.ExtensionContext): TestApi {
  const output = vscode.window.createOutputChannel('Rattle', { log: true });
  const antt = new AnttServer(output);
  server = antt;
  const goals = new GoalsPanel(antt);
  antt.onStatus = () => goals.refresh();

  // The server is for .antt files alone, so it waits for the first.
  const startFor = (document: vscode.TextDocument): void => {
    if (document.languageId === 'antt' && document.uri.scheme === 'file') {
      void antt.ensureStarted();
    }
  };
  const startIfNeeded = (): void => vscode.workspace.textDocuments.forEach(startFor);

  context.subscriptions.push(
    output,
    goals,
    registerOutline(output),
    registerSymbolInput(),
    vscode.commands.registerCommand('pitviper.restartServer', () => antt.restart(true)),
    vscode.commands.registerCommand('pitviper.showOutput', () => output.show()),
    vscode.commands.registerCommand('pitviper.showGoals', () => goals.show()),
    vscode.commands.registerCommand('pitviper.nextGoal', () => goals.go('next')),
    vscode.commands.registerCommand('pitviper.previousGoal', () => goals.go('previous')),
    vscode.commands.registerCommand('pitviper.startTutorial', () => startTutorial(context, antt, goals)),
    vscode.commands.registerCommand('pitviper.newScratch', async () => {
      const content = '-- Type \\to and a space, \\lam and a space, or \\== and a space.\n\n';
      const document = await vscode.workspace.openTextDocument({ language: 'antt', content });
      const end = new vscode.Position(2, 0);
      await vscode.window.showTextDocument(document, { selection: new vscode.Range(end, end) });
    }),
    vscode.commands.registerCommand('pitviper.setUpAntt', () => setUpAntt(context)),
    vscode.workspace.onDidOpenTextDocument(startFor),
    vscode.workspace.onDidGrantWorkspaceTrust(startIfNeeded),
    vscode.workspace.onDidChangeConfiguration((change) => {
      if (
        change.affectsConfiguration('rattle.enableLsp') ||
        change.affectsConfiguration('rattle.anttPath')
      ) {
        void antt.reconfigure(hasAnttOpen());
      }
    }),
  );
  startIfNeeded();
  return {
    status: () => antt.status,
    messages: () => antt.messages,
    goals: () => goals.state(),
    goalCount: () => goals.countText(),
    buildAntt: () => buildAntt(context),
    downloadAntt,
    startTutorial: (folder) => startTutorial(context, antt, goals, folder),
  };
}

export async function deactivate(): Promise<void> {
  await server?.dispose();
  server = undefined;
}

function hasAnttOpen(): boolean {
  return vscode.workspace.textDocuments.some(
    (it) => it.languageId === 'antt' && it.uri.scheme === 'file',
  );
}
