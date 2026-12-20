import * as assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { finished, nameBefore, namesOf, symbolOf } from '../../src/symbols';
import { readSample, root } from '../support/tokenize';

/** What a line becomes when these keys come one by one. */
function type(keys: string): string {
  let line = '';
  for (const key of keys) {
    const found = finished(line, key);
    line = found ? line.slice(0, found.start) + found.symbol + line.slice(found.end) : line;
    line += key;
  }
  return line;
}

test('each name gives one symbol, and is no single letter', () => {
  assert.equal([...namesOf.values()].flat().length, symbolOf.size);
  for (const [symbol, names] of namesOf) {
    assert.equal([...symbol].length, 1, symbol);
    assert.ok(names.length > 0, symbol);
    names.forEach((it) => assert.doesNotMatch(it, /^[A-Za-z0-9]$|\s|\\/, it));
  }
});

test('typing a name and going on', () => {
  assert.equal(type('\\lam x. x '), 'λ x. x ');
  assert.equal(type('f : \\nat \\to \\nat '), 'f : ℕ → ℕ ');
  assert.equal(type('a \\== b'), 'a ≡ b');
  assert.equal(type('x\\_1 '), 'x₁ ');
  assert.equal(type('(\\alpha)'), '(α)');
  assert.equal(type('\\{{A\\}}'), '⦃A\\}}');
  assert.equal(type('\\{{A\\}} '), '⦃A⦄ ');
});

test('a name that starts a longer one waits', () => {
  assert.equal(type('\\eta '), 'η ');
  assert.equal(type('\\times '), '× ');
  assert.equal(type('\\=== '), '≣ ');
  assert.equal(type('\\epsilon '), 'ε ');
});

test('what is no name stays, and so do escapes in strings', () => {
  assert.equal(type('\\nosuch '), '\\nosuch ');
  assert.equal(type('"a\\top b" '), '"a\\top b" ');
  assert.equal(type('"a\\"" \\to '), '"a\\"" → ');
  assert.equal(type("b'\\to "), "b'\\to ");
  assert.equal(type('A \\ B '), 'A \\ B ');
});

test('the list opens at a backslash outside of strings', () => {
  assert.equal(nameBefore('f : \\'), '\\');
  assert.equal(nameBefore('f : \\t'), '\\t');
  assert.equal(nameBefore('f : \\to x'), undefined);
  assert.equal(nameBefore('"\\'), undefined);
});

test('every symbol in the AnTT samples can be typed', () => {
  const missing = new Set<string>();
  for (const name of readdirSync(path.join(root, 'samples/antt')).filter((it) => it.endsWith('.antt'))) {
    for (const ch of readSample(`antt/${name}`)) {
      if (ch > '\u007f' && !namesOf.has(ch)) {
        missing.add(ch);
      }
    }
  }
  assert.deepEqual([...missing], []);
});
