import * as assert from 'node:assert/strict';
import { type Language, type Tokenized, readSample, scopesAt, tokenize } from './tokenize';

/** The line that holds this text, the text to look at in it, and a scope that it must have. */
export type Expectation = readonly [anchor: string, needle: string, scope: string, occurrence?: number];

export function check(file: Tokenized, expectations: readonly Expectation[]): void {
  for (const [anchor, needle, scope, occurrence] of expectations) {
    const scopes = scopesAt(file, anchor, needle, occurrence);
    assert.ok(
      scopes.includes(scope),
      `${JSON.stringify(needle)} in ${JSON.stringify(anchor)} should be ${scope}, but is ${scopes.join(' ')}`,
    );
  }
}

export async function checkSample(
  language: Language,
  name: string,
  expectations: readonly Expectation[],
): Promise<void> {
  check(await tokenize(language, readSample(name)), expectations);
}

/** That no token under the needle has a scope that starts like this. */
export function refuse(file: Tokenized, anchor: string, needle: string, prefix: string): void {
  const scopes = scopesAt(file, anchor, needle);
  assert.ok(
    !scopes.some((it) => it.startsWith(prefix)),
    `${JSON.stringify(needle)} in ${JSON.stringify(anchor)} should not be ${prefix}: ${scopes.join(' ')}`,
  );
}
