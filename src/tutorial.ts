// "Start Tutorial": a small project in the home folder, with proofs to fill in.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { downloadedAntt, libraryOf, writeTutorial } from './antt';
import type { GoalsPanel } from './goals';
import type { AnttServer } from './server';
import { builtAntt, FOLDER } from './setup';

export async function startTutorial(
  context: vscode.ExtensionContext,
  server: AnttServer,
  goals: GoalsPanel,
  folder = path.join(homedir(), 'pitviper-tutorial'),
): Promise<void> {
  if (!vscode.workspace.isTrusted) {
    void vscode.window.showWarningMessage('Trust this workspace first, or use an empty window. The tutorial runs AnTT.');
    return;
  }
  const antt = server.executable();
  if (antt === undefined) {
    const setUp = 'Set Up AnTT';
    const choice = await vscode.window.showInformationMessage(
      'The tutorial needs AnTT, which checks your proofs. Set it up first.',
      setUp,
    );
    if (choice === setUp) {
      await vscode.commands.executeCommand('pitviper.setUpAntt');
    }
    return;
  }
  const home = path.join(homedir(), FOLDER);
  const library = [antt, downloadedAntt(home), builtAntt(homedir())]
    .filter((it) => existsSync(it))
    .map(libraryOf)
    .find((it) => it !== undefined);
  if (library === undefined) {
    void vscode.window.showWarningMessage(
      `The tutorial needs AnTT's library, and there is none beside ${antt}. "Rattle: Set Up AnTT" gets both.`,
    );
    return;
  }
  const lesson = writeTutorial(path.join(context.extensionPath, 'resources', 'tutorial'), folder, library);
  const editor = await vscode.window.showTextDocument(vscode.Uri.file(lesson), {
    viewColumn: vscode.ViewColumn.One,
  });
  const hole = /= (\?)$/m.exec(editor.document.getText());
  if (hole) {
    const at = editor.document.positionAt(hole.index + 2);
    editor.selection = new vscode.Selection(at, at.translate(0, 1));
    editor.revealRange(new vscode.Range(at.translate(2), at.translate(2)));
  }
  goals.show();
}
