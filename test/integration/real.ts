// The extension against a real `antt lsp`. The workspace is Rattle's antt/docs/primer folder.
// ANTT_PATH names the program, as rattle.anttPath would.
//
// It says what the server answered, so that a person can read it, and it asserts little about wording.
import * as assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { TestApi } from '../../src/extension';

const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
const lines: string[] = [];
let api: TestApi;

const say = (text: string): void => {
  lines.push(text);
  console.log(text);
};

async function until<T>(what: string, look: () => T | Thenable<T>, ms = 20_000): Promise<Exclude<T, false | undefined>> {
  const start = Date.now();
  for (;;) {
    const found = await look();
    if (found) {
      say(`     ${what}: ${Date.now() - start} ms`);
      return found as Exclude<T, false | undefined>;
    }
    if (Date.now() - start > ms) {
      throw new Error(`timed out: ${what} (status ${api?.status()})`);
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

const open = (name: string): Thenable<vscode.TextEditor> =>
  vscode.window.showTextDocument(vscode.Uri.file(path.join(folder, 'src', name)));

/** Where `needle` stands in the first line that holds `anchor`. */
function at(document: vscode.TextDocument, anchor: string, needle: string): vscode.Position {
  const start = document.getText().indexOf(anchor);
  assert.ok(start >= 0, `no ${anchor}`);
  return document.positionAt(document.getText().indexOf(needle, start));
}

async function hover(document: vscode.TextDocument, position: vscode.Position): Promise<string> {
  const found = await vscode.commands.executeCommand<vscode.Hover[]>(
    'vscode.executeHoverProvider',
    document.uri,
    position,
  );
  return found
    .flatMap((it) => it.contents)
    .map((it) => (typeof it === 'string' ? it : it.value))
    .join('\n')
    .replaceAll('&nbsp;', ' ');
}

const show = (it: vscode.Diagnostic): string =>
  `${it.range.start.line + 1}:${it.range.start.character + 1} ${vscode.DiagnosticSeverity[it.severity]} ${it.message.slice(0, 160).replaceAll('\n', ' / ')}`;

const tests: [name: string, body: () => Promise<void>][] = [
  [
    'the server starts',
    async () => {
      say(`     extension host on ${process.platform}, folder ${folder}`);
      const wanted = process.env['ANTT_PATH'];
      if (wanted) {
        await vscode.workspace
          .getConfiguration('rattle')
          .update('anttPath', wanted, vscode.ConfigurationTarget.Global);
      }
      await open('Toy.antt');
      const extension = vscode.extensions.all.find((it) => it.packageJSON.name === 'pitviper');
      api = (await extension?.activate()) as TestApi;
      await until('running', () => api.status() === 'running');
      assert.deepEqual(api.messages(), []);
    },
  ],
  [
    'hover gives a type',
    async () => {
      const { document } = await open('Toy.antt');
      const text = await until('first hover', () => hover(document, at(document, 'iter-hi : ', 'iter-hi')));
      say(text);
      assert.match(text, /ℕ/);
    },
  ],
  [
    'go to definition, in the file and into the library',
    async () => {
      const { document } = await open('Toy.antt');
      const go = (position: vscode.Position): Thenable<(vscode.Location | vscode.LocationLink)[]> =>
        vscode.commands.executeCommand('vscode.executeDefinitionProvider', document.uri, position);
      for (const [anchor, needle, file] of [
        ['mid_cap t = ', 'Tri', 'Toy.antt'],
        ['from std.HLevel use Discrete', 'Discrete', 'HLevel.antt'],
      ] as const) {
        const [found] = await go(at(document, anchor, needle));
        assert.ok(found, `no definition of ${needle}`);
        const [uri, range] = 'uri' in found ? [found.uri, found.range] : [found.targetUri, found.targetRange];
        const target = await vscode.workspace.openTextDocument(uri);
        say(`     ${needle} -> ${uri.fsPath}:${range.start.line + 1}: ${target.lineAt(range.start.line).text}`);
        assert.equal(path.basename(uri.fsPath), file);
        assert.ok(target.lineAt(range.start.line).text.includes(needle));
      }
    },
  ],
  [
    'holes are reported where they stand',
    async () => {
      const { document } = await open('Holes.antt');
      const found = await until('diagnostics', () => {
        const all = vscode.languages.getDiagnostics(document.uri);
        return all.length > 0 && all;
      });
      found.forEach((it) => say(`     ${show(it)}`));
      assert.ok(found.some((it) => /[?]|\{!/.test(document.getText(it.range))));
      const { goals } = api.goals();
      goals.forEach((it) => say(`     ${it.line + 1}: ${it.hole} ${it.lines[0]}`));
      assert.ok(goals.length > 1 && goals.every((it) => it.lines[0]?.startsWith('⊢')));
      const editor = await open('Holes.antt');
      await vscode.commands.executeCommand('pitviper.showGoals');
      const [first] = goals;
      assert.ok(first);
      editor.selection = new vscode.Selection(first.line, 0, first.line, 0);
      const scope = await until('scope at the cursor', () => api.goals().goals[0]?.scope);
      scope.forEach((it) => say(`       ${it}`));
      assert.ok(scope.includes('u : A'));
    },
  ],
  [
    'an error comes with an edit, and goes with it',
    async () => {
      const editor = await open('Toy.antt');
      const { document } = editor;
      const before = vscode.languages.getDiagnostics(document.uri).map(show);
      say(`     before: ${before.length}`);
      const end = document.lineAt(document.lineCount - 1).range.end;
      await editor.edit((edit) => edit.insert(end, '\nwrong : ℕ\nwrong = no_such_name\n'));
      const errors = await until('an error', () => {
        const all = vscode.languages.getDiagnostics(document.uri);
        return all.some((it) => document.getText(it.range).includes('no_such_name')) && all;
      });
      errors.forEach((it) => say(`     ${show(it)}`));
      await vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup');
      await vscode.commands.executeCommand('undo');
      await until('it goes', () => vscode.languages.getDiagnostics(document.uri).length === before.length);
      assert.equal(document.isDirty, false);
    },
  ],
  [
    'format document',
    async () => {
      const { document } = await open('Toy.antt');
      const edits = await vscode.commands.executeCommand<vscode.TextEdit[] | undefined>(
        'vscode.executeFormatDocumentProvider',
        document.uri,
        { tabSize: 2, insertSpaces: true },
      );
      say(`     edits on a formatted file: ${edits?.length ?? 0}`);
      const editor = await open('Toy.antt');
      const signature = at(document, 'iter-hi : ', ' : ');
      await editor.edit((edit) => edit.insert(signature, '    '));
      await vscode.commands.executeCommand('editor.action.formatDocument');
      await until('the spaces go', () => !document.getText().includes('iter-hi     :'));
      await vscode.commands.executeCommand('workbench.action.files.revert');
    },
  ],
  [
    'semantic tokens, all of types that the extension declares or VS Code knows',
    async () => {
      const { document } = await open('Cubes.antt');
      const legend = await until('legend', () =>
        vscode.commands.executeCommand<vscode.SemanticTokensLegend | undefined>(
          'vscode.provideDocumentSemanticTokensLegend',
          document.uri,
        ),
      );
      const tokens = await until('tokens', () =>
        vscode.commands.executeCommand<vscode.SemanticTokens | undefined>(
          'vscode.provideDocumentSemanticTokens',
          document.uri,
        ),
      );
      const used = new Map<string, number>();
      for (let i = 3; i < tokens.data.length; i += 5) {
        const type = legend.tokenTypes[tokens.data[i] ?? 0] ?? '?';
        used.set(type, (used.get(type) ?? 0) + 1);
      }
      say(`     legend: ${legend.tokenTypes.join(' ')}`);
      say(`     used: ${[...used].map(([type, count]) => `${type} ${count}`).join(', ')}`);
      const known =
        'namespace type class enum interface struct typeParameter parameter variable property enumMember event function method macro label comment string keyword number regexp operator decorator'.split(' ');
      const manifest = JSON.parse(readFileSync(path.join(__dirname, '../package.json'), 'utf8')) as {
        contributes: { semanticTokenTypes: { id: string }[] };
      };
      const declared = manifest.contributes.semanticTokenTypes.map((it) => it.id);
      assert.deepEqual(legend.tokenTypes.filter((it) => !known.includes(it) && !declared.includes(it)), []);
      assert.ok(used.size > 3);
    },
  ],
  [
    'restart',
    async () => {
      const { document } = await open('Toy.antt');
      await vscode.commands.executeCommand('pitviper.restartServer');
      assert.equal(api.status(), 'running');
      const text = await until('hover again', () => hover(document, at(document, 'iter-hi : ', 'iter-hi')));
      assert.match(text, /ℕ/);
      assert.deepEqual(api.messages(), []);
    },
  ],
];

// Only with a finished build, since it takes half an hour without one.
if (existsSync(path.join(homedir(), '.pitviper/rattle/antt/target/release/antt'))) {
  tests.push([
    'the setup runs its script and sets the path',
    async () => {
      const settings = (): vscode.WorkspaceConfiguration => vscode.workspace.getConfiguration('rattle');
      await settings().update('anttPath', undefined, vscode.ConfigurationTarget.Global);
      await until('antt is gone', () => api.status() === 'missing');
      assert.equal(await api.buildAntt(), true);
      assert.equal(
        settings().get('anttPath'),
        path.join(homedir(), '.pitviper/rattle/antt/target/release/antt'),
      );
      await until('running again', () => api.status() === 'running');
    },
  ]);
}

export async function run(): Promise<void> {
  let failed = 0;
  for (const [name, body] of tests) {
    say(`     ${name} …`);
    try {
      await body();
      say(`ok   ${name}`);
    } catch (error) {
      failed++;
      say(`FAIL ${name}\n${error instanceof Error ? error.stack : String(error)}`);
    }
  }
  say(`${tests.length - failed} of ${tests.length} tests passed with the real antt`);
  if (failed > 0) {
    throw new Error(lines.join('\n'));
  }
}
