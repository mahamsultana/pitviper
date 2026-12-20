// From no AnTT to a finished tutorial, with the real download, on x86-64 Linux. It installs into the
// workspace folder, and puts the setting back. If release.json is in that folder, it names an archive
// on disk, to try one that is not published yet.
import * as assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { Release } from '../../src/antt';
import type { TestApi } from '../../src/extension';

const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
const lines: string[] = [];
const say = (text: string): void => {
  lines.push(text);
  console.log(text);
  writeFileSync(path.join(folder, 'tutorial.log'), `${lines.join('\n')}\n`);
};

async function timed<T>(what: string, look: () => T | Thenable<T>, ms = 15_000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const found = await look();
    if (found) {
      say(`ok   ${what}: ${Date.now() - start} ms`);
      return found;
    }
    if (Date.now() - start > ms) {
      throw new Error(`timed out: ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

async function local(): Promise<Release | undefined> {
  const file = path.join(folder, 'release.json');
  if (!existsSync(file)) {
    return undefined;
  }
  const { archive, sha256, name } = JSON.parse(readFileSync(file, 'utf8')) as Record<'archive' | 'sha256' | 'name', string>;
  const server = createServer((_, response) => createReadStream(archive).pipe(response));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, sha256, name };
}

async function body(): Promise<void> {
  const extension = vscode.extensions.all.find((it) => it.packageJSON.name === 'pitviper');
  const api = (await extension?.activate()) as TestApi;
  const home = path.join(folder, 'home');
  const tutorial = path.join(folder, 'tutorial');
  [home, tutorial].forEach((it) => rmSync(it, { recursive: true, force: true }));

  assert.ok(await timed('download, check and unpack', async () => api.downloadAntt(await local(), home)));
  say(`     rattle.anttPath: ${vscode.workspace.getConfiguration('rattle').get('anttPath')}`);
  await api.startTutorial(tutorial);
  await vscode.commands.executeCommand('workbench.action.focusFirstEditorGroup');
  const editor = vscode.window.activeTextEditor;
  assert.equal(editor?.document.uri.fsPath, path.join(tutorial, 'src', 'Lib.antt'));
  assert.equal(editor.document.getText(editor.selection), '?');
  await timed('seven goals', () => api.goalCount() === '$(checklist) 7 goals left');
  await timed('the scope of the first', () => api.goals().goals[0]?.scope);
  say(`     ${JSON.stringify(api.goals().goals[0])}`);

  const answers = ['a', 'f a', 'refl', 'sym p', 'p \\. q', 'refl', 'ap suc (zero_plus n)'];
  for (const [index, answer] of answers.entries()) {
    // The selection reaches the window a moment after the command has set it.
    await new Promise((resolve) => setTimeout(resolve, 300));
    for (const text of answer) {
      await vscode.commands.executeCommand('type', { text });
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    const left = answers.length - 1 - index;
    const count = left === 0 ? '$(pass) No goals left' : `$(checklist) ${left === 1 ? '1 goal' : `${left} goals`} left`;
    await timed(`after "${editor.document.lineAt(editor.selection.active).text}", ${left} left`, () => api.goalCount() === count && api.goals().errors === 0);
    if (left > 0) {
      await vscode.commands.executeCommand('pitviper.nextGoal');
      assert.equal(editor.document.getText(editor.selection), '?');
    }
  }
  assert.ok(await editor.document.save());
}

export async function run(): Promise<void> {
  const settings = (): vscode.WorkspaceConfiguration => vscode.workspace.getConfiguration('rattle');
  const before = settings().inspect<string>('anttPath')?.globalValue;
  try {
    await settings().update('anttPath', undefined, vscode.ConfigurationTarget.Global);
    await body();
    say('The tutorial is done.');
  } catch (error) {
    say(`FAIL ${error instanceof Error ? error.stack : String(error)}`);
    throw error;
  } finally {
    await settings().update('anttPath', before, vscode.ConfigurationTarget.Global);
  }
}
