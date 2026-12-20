import * as assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { compare } from '../support/compare';
import { root } from '../support/tokenize';

interface Snippet {
  readonly prefix: string;
  readonly description: string;
  readonly body: string | readonly string[];
}

/** What the editor inserts: each placeholder's default, also where its number stands again. */
function expand(body: string): string {
  const defaults = new Map<string, string>();
  return body
    .replace(/\$\{(\d+):([^}]*)\}/g, (_, number: string, text: string) => {
      defaults.set(number, text);
      return text;
    })
    .replace(/\$(\d+)/g, (_, number: string) => defaults.get(number) ?? '');
}

for (const language of ['rattle', 'antt'] as const) {
  const file = path.join(root, 'snippets', `${language}.json`);
  const snippets = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Snippet>;

  test(`${language} snippets have prefixes of their own`, () => {
    const prefixes = Object.values(snippets).map((it) => it.prefix);
    assert.equal(new Set(prefixes).size, prefixes.length);
  });

  for (const [name, snippet] of Object.entries(snippets)) {
    test(`${language} snippet "${name}" gives whole text in that language`, async () => {
      const text = expand(typeof snippet.body === 'string' ? snippet.body : snippet.body.join('\n'));
      assert.doesNotMatch(text, /\$\{?\d/);
      const { differences, depth } = await compare(language, text);
      assert.deepEqual(differences, []);
      assert.equal(depth, 1, 'a bracket or a clause is left open');
      assert.ok(snippet.description.length > 0);
    });
  }
}
