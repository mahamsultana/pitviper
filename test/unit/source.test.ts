import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Declaration, findDeclarations } from '../../src/anttSource';
import { describe, findItems, mask } from '../../src/rattleSource';
import { readSample } from '../support/tokenize';

const names = (text: string): string[] => findItems(text).map((it) => `${it.kind} ${it.name} ${it.clauses}`);

test('the items of a sample, with their contracts', () => {
  const text = readSample('rattle/chunks.rt');
  assert.deepEqual(names(text), ['fn each_chunk 4', 'fn between 3', 'fn number_rows 2']);
  const item = findItems(text)[0];
  assert.ok(item);
  const { head } = describe(text, item);
  assert.match(head, /^pub fn each_chunk<T, F>\(/m);
  assert.match(head, /panics_only_if \{ .* \}$/);
});

test('every fn of the samples is found', () => {
  for (const name of ['algebra', 'asm_fn', 'bank', 'by_layout', 'chunks', 'clauses', 'expr', 'lexical']) {
    const text = readSample(`rattle/${name}.rt`);
    const want = [...mask(text).matchAll(/\bfn\s+(?:r#)?([A-Za-z_]\w*)/g)].map((it) => it[1]);
    const got = findItems(text).filter((it) => it.kind === 'fn').map((it) => it.name);
    assert.deepEqual(got, want, name);
  }
});

test('a contract ends where the body starts', () => {
  const text = [
    '/// Says what.',
    '#[total]',
    'pub fn f(x: u8) -> u8',
    '    requires { g { x } }',
    '    ghost y: { ℕ } = { 0 }',
    '    ensures ok { result ≡ x -- it\'s } }',
    '    }',
    '{ if x == 1 { x } else { x } }',
    'fn g();',
  ].join('\n');
  const [f, g] = findItems(text);
  assert.ok(f && g);
  assert.equal(f.clauses, 3);
  assert.equal(text.slice(f.headEnd, f.end), '{ if x == 1 { x } else { x } }');
  assert.deepEqual(describe(text, f).comment, 'Says what.');
  assert.match(describe(text, f).head, /^#\[total\]\npub fn f/);
  assert.equal(g.name, 'g');
});

test('comments and strings hold no items, and several may share a line', () => {
  assert.deepEqual(names('// fn a() {}\n/* fn b() {} /* */ fn c() {} */\nlet s = r#"\nfn d() {}"#;\n'), []);
  assert.deepEqual(names("trait T { fn m<'a>(x: &'a u8); fn n() {} }\nimpl T for u8 {}"), [
    'trait T 0',
    'fn m 0',
    'fn n 0',
    'impl impl T for u8 0',
  ]);
});

const outline = (all: readonly Declaration[]): string[] =>
  all.flatMap((it) => [`${it.kind} ${it.name}`, ...outline(it.children).map((child) => `  ${child}`)]);

test('the declarations of a sample', () => {
  const found = outline(findDeclarations(readSample('antt/Toy.antt')));
  assert.deepEqual(found.slice(0, 11), [
    'record IsMeet',
    '  field is_set',
    '  field idem',
    '  field comm',
    '  field assoc',
    'function IsUnit',
    'function iter',
    'function iter_idem',
    "function iter_idem'",
    'function meet_left_comm',
    'function units_agree',
  ]);
  assert.ok(found.includes('function ◌⊓ᵗ◌'));
});

test('clauses belong to the signature above, and comments count for nothing', () => {
  const text = 'f : ℕ → ℕ\nf zero = zero\nf (suc n) = let y : ℕ\n                y = n in y\n{- g : T -}\n-- h : T\nmod M where\n  k : T\n  k = x\n';
  const found = findDeclarations(text);
  assert.deepEqual(outline(found), ['function f', 'mod M', '  function k']);
  assert.equal(found[0]?.lastLine, 3);
  assert.equal(found[1]?.lastLine, 8);
});
