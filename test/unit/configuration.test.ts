// The patterns of the two language configurations, on lines of the samples.
import * as assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { root } from '../support/tokenize';

interface Configuration {
  readonly comments: { readonly lineComment: string; readonly blockComment: readonly [string, string] };
  readonly brackets: readonly (readonly [string, string])[];
  readonly wordPattern?: string;
  readonly indentationRules: {
    readonly increaseIndentPattern: string;
    readonly decreaseIndentPattern: string;
  };
  readonly onEnterRules: readonly { readonly beforeText: string }[];
}

const read = <T>(file: string): T => JSON.parse(readFileSync(path.join(root, file), 'utf8')) as T;
const rattle = read<Configuration>('language-configuration/rattle.json');
const antt = read<Configuration>('language-configuration/antt.json');

function holds(pattern: string, yes: readonly string[], no: readonly string[]): void {
  const it = new RegExp(pattern, 'u');
  yes.forEach((line) => assert.match(line, it));
  no.forEach((line) => assert.doesNotMatch(line, it));
}

test('comments', () => {
  assert.equal(rattle.comments.lineComment, '//');
  assert.deepEqual(rattle.comments.blockComment, ['/*', '*/']);
  assert.equal(antt.comments.lineComment, '--');
  assert.deepEqual(antt.comments.blockComment, ['{-', '-}']);
});

test('Rattle indentation', () => {
  holds(
    rattle.indentationRules.increaseIndentPattern,
    ['{', 'impl Expr {', '    ensures valid {', '    let parts = record(', '    for &x in readings {'],
    ['    requires { 0 < size }', '    kept', '    let x = [1, 2];', '// a comment {'],
  );
  holds(
    rattle.indentationRules.decreaseIndentPattern,
    ['}', '    }', '    );', '{', '    {}'],
    ['    requires { 0 < size }', '    { row.fill(y) };', 'fn f() {'],
  );
});

test('a signature with no body yet makes room for its clauses', () => {
  const pattern = rattle.onEnterRules[2]?.beforeText ?? '';
  holds(
    pattern,
    [
      'pub fn halves(n: u8) -> (u8, u8)',
      'fn hash(word: &[u8]) -> usize',
      '    pub async fn bump(n: &mut u8)',
      'pub(crate) fn peek(&self) -> TokenKind',
      'pub unsafe fn alloc<level l>(layout: Layout) -> *mut u8',
    ],
    ['fn main() -> u8 {', '    fn score(&self) -> u8;', 'let x = f(a)', '    f(a)'],
  );
});

test('AnTT indentation', () => {
  holds(
    antt.indentationRules.increaseIndentPattern,
    ['data Tri : Type 0 where', 'mutual', 'two_ticks = do', 'tri_meet = record {', 'mod _ {ℓ} where', 'x ='],
    // The body of a file's own `mod` line is not indented.
    ['mod proofs ⦃this_target : ThisTarget⦄ where', '-- somewhere', 'x = y', 'f : somewhere'],
  );
  holds(antt.indentationRules.decreaseIndentPattern, [']', '}', '  }'], ['  where', 'x = y']);
});

test('a double click takes a whole AnTT name', () => {
  const words = (text: string): string[] => text.match(new RegExp(antt.wordPattern ?? '', 'gu')) ?? [];
  assert.deepEqual(words("iter_idem' (find-given {ℓ}) ◌≡◌ a.b"), ["iter_idem'", 'find-given', 'ℓ', '◌≡◌', 'a', 'b']);
});

test('the manifest names files that exist, and nothing it lacks', () => {
  const manifest = read<{
    main: string;
    icon: string;
    license: string;
    categories: string[];
    contributes: {
      languages: { id: string; configuration: string; icon: { light: string; dark: string } }[];
      grammars: { path: string; scopeName: string }[];
      snippets: { path: string }[];
      commands: { command: string; category: string; title: string }[];
      configuration: { properties: Record<string, unknown> };
      walkthroughs: { steps: { media: { markdown: string } }[] }[];
    };
  }>('package.json');
  const { languages, grammars, snippets, commands, configuration, walkthroughs } = manifest.contributes;
  for (const file of [
    ...languages.flatMap((it) => [it.configuration, it.icon.light, it.icon.dark]),
    ...grammars.map((it) => it.path),
    ...snippets.map((it) => it.path),
    manifest.icon,
    ...walkthroughs.flatMap((it) => it.steps.map((step) => step.media.markdown)),
    'LICENSE',
    'README.md',
  ]) {
    assert.ok(existsSync(path.join(root, file)), file);
  }
  assert.deepEqual(manifest.categories, ['Programming Languages', 'Snippets']);
  assert.deepEqual(Object.keys(configuration.properties).sort(), [
    'rattle.anttPath',
    'rattle.enableLsp',
    'rattle.symbolInput',
  ]);
  assert.deepEqual(
    commands.map((it) => `${it.category}: ${it.title}`),
    [
      'Rattle: Start Tutorial',
      'Rattle: Show Goals',
      'Rattle: Go to Next Goal',
      'Rattle: Go to Previous Goal',
      'Rattle: Set Up AnTT',
      'Rattle: Restart Language Server',
      'Rattle: Show Output',
    ],
  );
});
