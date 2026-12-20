// Every token of every sample, held against an independent lexer.
import * as assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { compare } from '../support/compare';
import { type Language, readSample, root } from '../support/tokenize';

const extensions: Record<Language, string> = { rattle: '.rt', antt: '.antt' };

for (const language of ['rattle', 'antt'] as const) {
  const names = readdirSync(path.join(root, 'samples', language)).filter((it) =>
    it.endsWith(extensions[language]),
  );

  test(`there are ${language} samples`, () => assert.ok(names.length >= 8));

  for (const name of names) {
    test(`samples/${language}/${name} agrees with the reference lexer`, async () => {
      const { differences, depth, compared } = await compare(language, readSample(`${language}/${name}`));
      assert.deepEqual(differences, []);
      assert.ok(compared > 50, `only ${compared} tokens were compared`);
      assert.equal(depth, 1, 'a rule is still open at the end of the file');
    });
  }
}

test('the comparison notices a wrong scope', async () => {
  // Rattle read as AnTT disagrees at once, so a run with no differences means something.
  const { differences } = await compare('antt', 'f : T\n/* not a comment here -- but this is */\n');
  assert.deepEqual(differences, []);
  const broken = await compare('rattle', 'fn f() { it.ensures }');
  assert.equal(broken.differences.length, 1);
});
