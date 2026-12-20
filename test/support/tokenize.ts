// Runs the shipped grammars in the same engine as VS Code: vscode-textmate over Oniguruma.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import * as oniguruma from 'vscode-oniguruma';
import * as textmate from 'vscode-textmate';

// Both the tests and the sweep are run by npm, from the project's folder.
export const root = process.cwd();

export type Language = 'rattle' | 'antt';

export interface Token {
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly scopes: readonly string[];
}

export interface Tokenized {
  readonly lines: readonly string[];
  readonly tokens: readonly Token[];
  /** How many rules are still open at the end. 1 means none but the grammar itself. */
  readonly depth: number;
}

async function loadGrammars(): Promise<Record<Language, textmate.IGrammar>> {
  const wasm = createRequire(path.join(root, 'package.json')).resolve(
    'vscode-oniguruma/release/onig.wasm',
  );
  await oniguruma.loadWASM(readFileSync(wasm));
  const registry = new textmate.Registry({
    onigLib: Promise.resolve({
      createOnigScanner: (sources) => new oniguruma.OnigScanner(sources),
      createOnigString: (text) => new oniguruma.OnigString(text),
    }),
    loadGrammar: async (scope) => {
      const file = path.join(root, 'syntaxes', `${scope.replace('source.', '')}.tmLanguage.json`);
      return textmate.parseRawGrammar(readFileSync(file, 'utf8'), file);
    },
  });
  const [rattle, antt] = await Promise.all([
    registry.loadGrammar('source.rattle'),
    registry.loadGrammar('source.antt'),
  ]);
  if (!rattle || !antt) {
    throw new Error('a grammar did not load');
  }
  return { rattle, antt };
}

let grammars: Promise<Record<Language, textmate.IGrammar>> | undefined;

export async function tokenize(language: Language, text: string): Promise<Tokenized> {
  grammars ??= loadGrammars();
  const grammar = (await grammars)[language];
  const lines = text.split(/\r?\n/);
  const tokens: Token[] = [];
  let state: textmate.StateStack = textmate.INITIAL;
  lines.forEach((content, line) => {
    const result = grammar.tokenizeLine(content, state);
    for (const it of result.tokens) {
      const end = Math.min(it.endIndex, content.length);
      if (it.startIndex < end) {
        const piece = content.slice(it.startIndex, end);
        tokens.push({ line, start: it.startIndex, end, text: piece, scopes: it.scopes });
      }
    }
    state = result.ruleStack;
  });
  return { lines, tokens, depth: state.depth };
}

/** The scopes at the `occurrence`-th place (from 0) where `needle` stands in the line with `anchor`. */
export function scopesAt(
  file: Tokenized,
  anchor: string,
  needle: string,
  occurrence = 0,
): readonly string[] {
  const line = file.lines.findIndex((it) => it.includes(anchor));
  if (line < 0) {
    throw new Error(`no line holds ${JSON.stringify(anchor)}`);
  }
  const content = file.lines[line] ?? '';
  let column = content.indexOf(needle);
  for (let seen = 0; seen < occurrence && column >= 0; seen++) {
    column = content.indexOf(needle, column + 1);
  }
  if (column < 0) {
    throw new Error(`${JSON.stringify(needle)} is not in ${JSON.stringify(content)}`);
  }
  // Every token under the needle has to agree, so take the scopes that they share.
  const under = file.tokens.filter(
    (it) => it.line === line && it.start < column + needle.length && it.end > column,
  );
  const [first, ...rest] = under;
  if (!first) {
    return [];
  }
  return first.scopes.filter((scope) => rest.every((it) => it.scopes.includes(scope)));
}

export function readSample(name: string): string {
  return readFileSync(path.join(root, 'samples', name), 'utf8');
}
