// The extension in a real VS Code. The server is workspace/lsp.js, and not the real `antt`.
import * as assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { TestApi } from '../../src/extension';

const node = process.env['RATTLE_TEST_NODE'] ?? 'node';
const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
const mode = path.join(folder, 'mode.txt');
const tests: [name: string, body: () => Promise<void>][] = [];
const test = (name: string, body: () => Promise<void>): void => void tests.push([name, body]);

let api: TestApi;

async function until<T>(what: string, look: () => T | Promise<T>, ms = 15_000): Promise<NonNullable<T>> {
  const end = Date.now() + ms;
  for (;;) {
    const found = await look();
    if (found) {
      return found;
    }
    if (Date.now() > end) {
      throw new Error(`timed out: ${what} (status ${api?.status()})`);
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

const open = (name: string): Thenable<vscode.TextEditor> =>
  vscode.window.showTextDocument(vscode.Uri.file(path.join(folder, name)));

async function openFile(name: string, content: string): Promise<vscode.TextEditor> {
  writeFileSync(path.join(folder, name), content);
  const editor = await open(name);
  await vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup');
  return editor;
}

/** A new document in an editor that has the focus, which a view of VS Code's may have taken. */
async function openNew(language: string, content: string): Promise<vscode.TextEditor> {
  const editor = await vscode.window.showTextDocument(
    await vscode.workspace.openTextDocument({ language, content }),
  );
  await vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup');
  return editor;
}

const set = (key: string, value: unknown): Thenable<void> =>
  vscode.workspace.getConfiguration('rattle').update(key, value, vscode.ConfigurationTarget.Global);

async function hover(uri: vscode.Uri): Promise<string | undefined> {
  const found = await vscode.commands.executeCommand<vscode.Hover[]>(
    'vscode.executeHoverProvider',
    uri,
    new vscode.Position(0, 0),
  );
  const [content] = found[0]?.contents ?? [];
  const text = typeof content === 'string' ? content : content?.value;
  // The client makes Markdown of plain text.
  return text?.replaceAll('&nbsp;', ' ');
}

async function replaceAll(editor: vscode.TextEditor, text: string): Promise<void> {
  const all = new vscode.Range(0, 0, editor.document.lineCount, 0);
  assert.ok(await editor.edit((edit) => edit.replace(all, text)));
}

test('a .rt file is highlighted, and starts no server', async () => {
  const { document } = await open('chunks.rt');
  assert.equal(document.languageId, 'rattle');
  const extension = vscode.extensions.all.find((it) => it.packageJSON.name === 'pitviper');
  assert.ok(extension);
  api = (await extension.activate()) as TestApi;
  assert.equal(api.status(), 'stopped');
  // Internal to VS Code: the scopes that its own tokenizer gives.
  const tokens = await vscode.commands.executeCommand<{ c: string; t: string }[]>(
    '_workbench.captureSyntaxTokens',
    document.uri,
  );
  const lambda = tokens.find((it) => it.c === 'λ');
  assert.match(lambda?.t ?? '', /meta\.embedded\.block\.antt.*keyword\.other\.lambda\.antt/);
});

test('a missing binary gives one message, and breaks nothing', async () => {
  await set('anttPath', 'no-such-antt');
  const { document } = await open('Toy.antt');
  assert.equal(document.languageId, 'antt');
  await until('the server is missing', () => api.status() === 'missing');
  await open('Holes.antt');
  await open('Toy.antt');
  assert.equal(api.messages().length, 1);
  assert.match(api.messages()[0] ?? '', /`no-such-antt` is not on PATH.*rattle\.anttPath/);
});

test('both commands exist and run with no server', async () => {
  const commands = await vscode.commands.getCommands(true);
  assert.ok(commands.includes('pitviper.restartServer') && commands.includes('pitviper.showOutput'));
  await vscode.commands.executeCommand('pitviper.showOutput');
  await vscode.commands.executeCommand('pitviper.restartServer');
  assert.equal(api.status(), 'missing');
  // The user asked, so the user is told again.
  assert.equal(api.messages().length, 2);
});

test('a new path starts the server, which answers', async () => {
  const { document } = await open('Holes.antt');
  await set('anttPath', node);
  await until('the server runs', () => api.status() === 'running');
  await until('a diagnostic', () => vscode.languages.getDiagnostics(document.uri).length > 0);
  assert.equal(vscode.languages.getDiagnostics(document.uri)[0]?.code, 'Goal');
  assert.match((await hover(document.uri)) ?? '', /fake hover/);

  const at = new vscode.Position(1, 0);
  const [definition] = await vscode.commands.executeCommand<vscode.Location[]>(
    'vscode.executeDefinitionProvider',
    document.uri,
    at,
  );
  assert.equal(definition?.uri.toString(), document.uri.toString());
  const edits = await vscode.commands.executeCommand<vscode.TextEdit[]>(
    'vscode.executeFormatDocumentProvider',
    document.uri,
    { tabSize: 2, insertSpaces: true },
  );
  assert.equal(edits[0]?.newText, '-- formatted\n');
  const legend = await vscode.commands.executeCommand<vscode.SemanticTokensLegend>(
    'vscode.provideDocumentSemanticTokensLegend',
    document.uri,
  );
  assert.ok(legend.tokenTypes.includes('hole'));
});

test('the restart command gives a new process', async () => {
  const { document } = await open('Holes.antt');
  const before = await hover(document.uri);
  await vscode.commands.executeCommand('pitviper.restartServer');
  assert.equal(api.status(), 'running');
  const after = await until('an answer', () => hover(document.uri));
  assert.notEqual(after, before);
});

test('a server that crashes once comes back', async () => {
  const editor = await open('Holes.antt');
  const before = await hover(editor.document.uri);
  assert.ok(before);
  writeFileSync(mode, 'crash once');
  await replaceAll(editor, `${editor.document.getText()}\n`);
  await until('another process', async () => {
    const now = await hover(editor.document.uri);
    return now !== undefined && now !== before;
  });
  assert.equal(api.status(), 'running');
});

test('a server that keeps crashing is left alone, with one message', async () => {
  const told = api.messages().length;
  const editor = await open('Holes.antt');
  const text = editor.document.getText();
  await replaceAll(editor, 'CRASH\n');
  await until('it gives up', () => api.status() === 'failed');
  assert.equal(api.messages().length, told + 1);
  await replaceAll(editor, text);
  await vscode.commands.executeCommand('pitviper.restartServer');
  assert.equal(api.status(), 'running');
  await until('an answer', () => hover(editor.document.uri));
});

test('a program that is no language server gives one message', async () => {
  const told = api.messages().length;
  writeFileSync(mode, 'exit');
  await vscode.commands.executeCommand('pitviper.restartServer');
  assert.equal(api.status(), 'failed');
  assert.equal(api.messages().length, told + 1);
  // Opening more files does not try again by itself.
  await open('Toy.antt');
  assert.equal(api.status(), 'failed');
  rmSync(mode);
});

test('a server that never answers can be restarted', async () => {
  writeFileSync(mode, 'silent');
  const stuck = vscode.commands.executeCommand('pitviper.restartServer');
  await until('it is starting', () => api.status() === 'starting');
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(api.status(), 'starting');
  rmSync(mode);
  await vscode.commands.executeCommand('pitviper.restartServer');
  await stuck;
  assert.equal(api.status(), 'running');
});

test('rattle.enableLsp turns the server off and on', async () => {
  const { document } = await open('Holes.antt');
  await set('enableLsp', false);
  await until('it stops', () => api.status() === 'stopped');
  assert.deepEqual(vscode.languages.getDiagnostics(document.uri), []);
  await set('enableLsp', true);
  await until('it runs', () => api.status() === 'running');
});

test('typing a contract indents its clauses and not its body', async () => {
  const editor = await openNew('rattle', '');
  for (const text of ['fn f(n: u8) -> u8', '\n', 'requires { n < 9 ', '}', '\n', '{', '\n', 'n']) {
    await vscode.commands.executeCommand('type', { text });
    // Nobody types faster than this, and VS Code acts on a bracket only in a tokenized line.
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const text = (): string => editor.document.getText().replace(/\r\n/g, '\n');
  await until('the last key', () => text().includes('    n\n'));
  assert.equal(text(), 'fn f(n: u8) -> u8\n    requires { n < 9 }\n{\n    n\n}');
});

test('comments are toggled in the language under the cursor', async () => {
  const content = 'fn f()\n    requires {\n        a ≡ b\n    }\n{}\n';
  const editor = await openNew('rattle', content);
  const { document } = editor;
  const toggle = async (line: number): Promise<string> => {
    editor.selection = new vscode.Selection(line, 0, line, 0);
    await vscode.commands.executeCommand('editor.action.commentLine');
    return document.lineAt(line).text;
  };
  // The line has to be tokenized before VS Code knows its language.
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(await toggle(2), '        -- a ≡ b');
  assert.equal(await toggle(0), '// fn f()');
});

test('brackets close in AnTT', async () => {
  const { document } = await openNew('antt', '');
  for (const text of ['{', '-']) {
    await vscode.commands.executeCommand('type', { text });
  }
  assert.equal(document.getText(), '{--}');
});

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function typeKeys(keys: string, ms: number): Promise<void> {
  for (const text of keys) {
    await vscode.commands.executeCommand('type', { text });
    await pause(ms);
  }
}

test('symbols are typed by name, slowly, fast and before a new line', async () => {
  const { document } = await openNew('antt', '');
  await typeKeys('f : \\nat \\to \\nat ', 40);
  await until('the last symbol', () => document.getText() === 'f : ℕ → ℕ ');
  const quick = await openNew('antt', '');
  await typeKeys('\\lam x\\_1 \\== ', 0);
  await until('the last symbol', () => quick.document.getText() === 'λ x₁ ≡ ');
  await typeKeys('\\alpha\n', 40);
  await until('the last symbol', () => /^λ x₁ ≡ α\r?\n$/.test(quick.document.getText()));
});

test('Enter makes a new line in AnTT, and takes no suggestion', async () => {
  // Lines end in names such as `p` there, and a snippet may start with the same letter.
  const { document } = await openNew('antt', '');
  assert.equal(vscode.workspace.getConfiguration('editor', document).get('acceptSuggestionOnEnter'), 'off');
});

test('undo brings back the name that was typed', async () => {
  const { document } = await openNew('antt', '');
  await typeKeys('\\to ', 60);
  await until('the symbol', () => document.getText() === '→ ');
  await vscode.commands.executeCommand('undo');
  assert.equal(document.getText(), '\\to ');
  await pause(200);
  assert.equal(document.getText(), '\\to ');
});

test('symbols are listed, told on hover, and can be turned off', async () => {
  const { document } = await openNew('antt', '𝓜 → \\t');
  const list = async (): Promise<string[]> => {
    const { items } = await vscode.commands.executeCommand<vscode.CompletionList>(
      'vscode.executeCompletionItemProvider',
      document.uri,
      new vscode.Position(0, 7),
    );
    // VS Code's own list of the words in open files has plain strings.
    return items.flatMap((it) => (typeof it.label === 'string' ? [] : [it.label.label]));
  };
  const listed = await list();
  assert.ok(listed.includes('\\to'), listed.slice(0, 20).join(' '));
  assert.match((await hover(document.uri)) ?? '', /𝓜 +Type `\\cM`/);
  await set('symbolInput', false);
  assert.ok(!(await list()).includes('\\to'));
  assert.equal(await hover(document.uri), undefined);
  await set('symbolInput', undefined);
});

test('a .rt file has an outline, and contracts on hover across files', async () => {
  const { document } = await open('chunks.rt');
  const symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[]>(
    'vscode.executeDocumentSymbolProvider',
    document.uri,
  );
  assert.deepEqual(symbols.map((it) => it.name), ['each_chunk', 'between', 'number_rows']);
  assert.equal(symbols[0]?.detail, '4 contract clauses');

  const other = path.join(folder, 'other.rt');
  writeFileSync(other, 'fn main() {\n    number_rows(x, 3);\n}\n');
  const caller = await vscode.workspace.openTextDocument(other);
  const at = new vscode.Position(1, 8);
  const [found] = await vscode.commands.executeCommand<vscode.Hover[]>('vscode.executeHoverProvider', caller.uri, at);
  const [content] = found?.contents ?? [];
  assert.match((content as vscode.MarkdownString).value, /fn number_rows[^]*requires/);
  const [definition] = await vscode.commands.executeCommand<vscode.Location[]>(
    'vscode.executeDefinitionProvider',
    caller.uri,
    at,
  );
  assert.equal(path.basename(definition?.uri.fsPath ?? ''), 'chunks.rt');
});

test('an .antt file has an outline', async () => {
  const { document } = await open('Toy.antt');
  const symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[]>(
    'vscode.executeDocumentSymbolProvider',
    document.uri,
  );
  assert.deepEqual(symbols.slice(0, 2).map((it) => it.name), ['IsMeet', 'IsUnit']);
});

test('the goals panel follows the cursor', async () => {
  const editor = await open('Holes.antt');
  await until('it runs', () => api.status() === 'running');
  await vscode.commands.executeCommand('pitviper.showGoals');
  await until('goals', () => api.goals().goals.length > 0);
  const [first] = api.goals().goals;
  assert.ok(first);
  assert.equal(first.hole, '?');
  assert.deepEqual(first.lines, ['⊢ n ≡ n', 'the term in the hole does not fit']);
  assert.equal(first.scope, undefined);
  await until('the panel', () =>
    vscode.window.tabGroups.all.some((it) => it.tabs.some((tab) => tab.label === 'AnTT Goals')),
  );
  editor.selection = new vscode.Selection(first.line, 0, first.line, 0);
  await until('the goal at the cursor', () => api.goals().here.includes(0));
  await until('its scope', () => api.goals().goals[0]?.scope);
  assert.deepEqual(api.goals().goals[0]?.scope, ['n : ℕ', 'h : n ≡ n']);
  editor.selection = new vscode.Selection(0, 0, 0, 0);
  await until('no goal at the cursor', () => api.goals().here.length === 0);
});

test('the goal commands go round, and the status bar counts', async () => {
  const editor = await openFile('Three.antt', 'a = ?\nb = f ?\nc = ?\n');
  await until('it counts', () => api.goalCount() === '$(checklist) 3 goals left');
  const go = async (way: string): Promise<string> => {
    await vscode.commands.executeCommand(`pitviper.${way}Goal`);
    const { start, end } = editor.selection;
    return `${start.line}:${start.character}-${end.character}`;
  };
  // The cursor is before the first hole.
  assert.equal(await go('next'), '0:4-5');
  assert.equal(await go('next'), '1:6-7');
  assert.equal(await go('next'), '2:4-5');
  assert.equal(await go('next'), '0:4-5');
  assert.equal(await go('previous'), '2:4-5');
  assert.equal(await go('previous'), '1:6-7');
  await vscode.commands.executeCommand('type', { text: 'x' });
  await until('one fewer', () => api.goalCount() === '$(checklist) 2 goals left');
  await replaceAll(editor, 'a = x\n');
  await until('none', () => api.goalCount() === '$(pass) No goals left');
  const before = editor.selection;
  await vscode.commands.executeCommand('pitviper.nextGoal');
  assert.ok(editor.selection.isEqual(before));
  await open('chunks.rt');
  assert.equal(api.goalCount(), undefined);
});

test('a download that fails changes nothing', async () => {
  const before = vscode.workspace.getConfiguration('rattle').get('anttPath');
  const release = { url: 'http://127.0.0.1:9/antt.tar.gz', sha256: '', name: 'antt' };
  assert.equal(await api.downloadAntt(release, path.join(folder, 'home')), false);
  assert.equal(vscode.workspace.getConfiguration('rattle').get('anttPath'), before);
});

export async function run(): Promise<void> {
  let failed = 0;
  const only = new RegExp(process.env['RATTLE_TEST_ONLY'] ?? '');
  const chosen = tests.filter(([it]) => only.test(it));
  for (const [name, body] of chosen) {
    try {
      await body();
      console.log(`ok   ${name}`);
    } catch (error) {
      failed++;
      console.log(`FAIL ${name}\n${error instanceof Error ? error.stack : String(error)}`);
    }
  }
  console.log(`${chosen.length - failed} of ${chosen.length} integration tests passed`);
  if (failed > 0) {
    throw new Error(`${failed} integration tests failed`);
  }
}
