// Holds a grammar's scopes against the reference lexer's tokens.
import { type Kind, type ReferenceToken, lexAntt, lexRattle } from './referenceLexer';
import { type Language, type Token, tokenize } from './tokenize';

export interface Difference {
  readonly line: number;
  readonly column: number;
  readonly text: string;
  readonly expected: string;
  readonly scopes: string;
}

const KEYWORD = /^(?:keyword\.(?:control|other)|storage\.|variable\.language|constant\.language|support\.type\.(?:universe|cubical)|invalid\.illegal\.reserved)/;

/** What a token's innermost scopes say that it is, in the reference's terms. */
function agrees(kind: Kind, language: Language, scopes: readonly string[]): boolean {
  const has = (it: RegExp): boolean => scopes.some((scope) => it.test(scope));
  const inner = scopes[scopes.length - 1] ?? '';
  if (language === 'antt' && !scopes.some((it) => it === 'source.antt' || it === 'meta.embedded.block.antt')) {
    return false;
  }
  switch (kind) {
    case 'comment':
      return has(/^comment\./);
    case 'string':
      return has(/^string\./);
    case 'number':
      return has(/^constant\.numeric\./);
    case 'lifetime':
      return /^(?:storage\.modifier\.lifetime|entity\.name\.label)/.test(inner);
    case 'contract':
      return inner === 'keyword.other.contract.rattle';
    case 'keyword':
      return KEYWORD.test(inner) && !has(/^(?:comment|string)\./);
    case 'hole':
      return has(/^invalid\.unimplemented\.hole/);
    case 'sign':
      return /^(?:keyword\.operator\.antt|punctuation\.section\.brackets|variable\.language\.placeholder)/.test(inner);
    case 'name':
      return !has(/^(?:comment|string|constant\.numeric|invalid)\./);
  }
}

/**
 * `from`, `instance` and the like are names to AnTT's lexer, and so are Rattle's `macro_rules` or
 * `pin`. Where a name may be a keyword by its place, the grammar may say so.
 */
export async function compare(
  language: Language,
  text: string,
): Promise<{ differences: Difference[]; depth: number; compared: number }> {
  const source = text.replace(/\r\n/g, '\n');
  const file = await tokenize(language, source);
  const starts: number[] = [0];
  for (let at = source.indexOf('\n'); at >= 0; at = source.indexOf('\n', at + 1)) {
    starts.push(at + 1);
  }
  let reference: ReferenceToken[] = [];
  if (language === 'rattle') {
    reference = lexRattle(source);
  } else {
    lexAntt(source, 0, false, reference);
  }

  const differences: Difference[] = [];
  const offset = (it: Token): number => (starts[it.line] ?? 0) + it.start;
  let cursor = 0;
  for (const expected of [...reference].sort((a, b) => a.start - b.start)) {
    while (cursor > 0 && offset(file.tokens[cursor - 1] as Token) >= expected.start) {
      cursor--;
    }
    while (cursor < file.tokens.length) {
      const token = file.tokens[cursor] as Token;
      if (offset(token) + token.text.length > expected.start) {
        break;
      }
      cursor++;
    }
    for (let index = cursor; index < file.tokens.length; index++) {
      const token = file.tokens[index] as Token;
      if (offset(token) >= expected.end) {
        break;
      }
      // White space at a token's edge may go with either neighbor.
      const from = Math.max(offset(token), expected.start);
      const to = Math.min(offset(token) + token.text.length, expected.end);
      if (source.slice(from, to).trim() === '') {
        continue;
      }
      if (!agrees(expected.kind, expected.language, token.scopes)) {
        differences.push({
          line: token.line + 1,
          column: token.start + 1,
          text: source.slice(expected.start, Math.min(expected.end, expected.start + 60)),
          expected: `${expected.language} ${expected.kind}`,
          scopes: token.scopes.join(' '),
        });
        break;
      }
    }
  }
  return { differences, depth: file.depth, compared: reference.length };
}
