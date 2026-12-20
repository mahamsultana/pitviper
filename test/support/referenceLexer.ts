// A second, independent reading of both languages, to hold the grammars against.
//
// It follows the Rattle repository's own lexers rule by rule: rattle/compiler/syntax/src/scan.rt and
// keyword.rt for Rattle, specs/AnttText.antt for where AnTT text ends, and section 2.1 of
// antt/docs/elaborator/s2-lexing-layout-mixfix.md for AnTT. It shares no code with the grammars.

export type Kind =
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'contract'
  | 'lifetime'
  | 'name'
  | 'hole'
  | 'sign';

export interface ReferenceToken {
  readonly kind: Kind;
  readonly start: number;
  readonly end: number;
  readonly language: 'rattle' | 'antt';
}

const RATTLE_KEYWORDS = new Set(
  `_ as break continue else ensures false fn if let loop mut pub requires return true use while Self
   abstract async await become box const crate do dyn enum extern final for gen ghost impl in macro
   match mod move override priv ref self static struct super trait try type typeof unsafe unsized
   virtual where yield`.split(/\s+/),
);
const CONTRACT_WORDS = new Set(['requires', 'ensures', 'ghost']);
const CLAUSE_NAMES = new Set(['always', 'canceled', 'panics_only_if', 'spec', 'total_if']);
const NOT_RAW = new Set(['_', 'crate', 'Self', 'self', 'super', 'ensures', 'ghost', 'requires']);

const ANTT_WORDS = new Set(
  `data record where deriving module mutual use mod pub package unfoldable abbrev axiom unfold open
   unfolding ruleset let in do elim as infix infixl infixr Type 𝕀 𝔽 coe fcoe tcoe hcom com λ → × : =
   ↦ | [ ] _`.split(/\s+/),
);
const ANTT_SIGNS = new Set(['→', '×', ':', '=', '↦', '|', '[', ']', '_']);

const isWord = (it: string | undefined): boolean => it !== undefined && /^[A-Za-z0-9_]$/.test(it);
const isDigit = (it: string | undefined): boolean => it !== undefined && /^[0-9]$/.test(it);

function wordEnd(text: string, start: number): number {
  let end = start;
  while (isWord(text[end])) {
    end++;
  }
  return end;
}

function blockEnd(text: string, start: number, open: string, close: string): number {
  let depth = 1;
  let at = start + 2;
  while (at < text.length) {
    const pair = text.slice(at, at + 2);
    if (pair === open) {
      depth++;
      at += 2;
    } else if (pair === close) {
      depth--;
      at += 2;
      if (depth === 0) {
        return at;
      }
    } else {
      at++;
    }
  }
  return text.length;
}

const lineEnd = (text: string, start: number): number => {
  const end = text.indexOf('\n', start);
  return end < 0 ? text.length : end;
};

/** scan.rt, `quoted`: a string, a character or a lifetime. */
function quoted(text: string, start: number): { end: number; isLifetime: boolean } {
  const quote = text[start];
  const first = text.codePointAt(start + 1);
  const after = start + 1 + (first !== undefined && first > 0xffff ? 2 : 1);
  if (quote === '"' || text[start + 1] === '\\' || text[after] === quote) {
    for (let at = start + 1; at < text.length; at++) {
      if (text[at] === '\\') {
        at++;
      } else if (text[at] === quote) {
        return { end: at + 1, isLifetime: false };
      }
    }
    return { end: start + 1, isLifetime: false };
  }
  return { end: wordEnd(text, start + 1), isLifetime: true };
}

/** scan.rt, `number_len`. */
function numberEnd(text: string, start: number): number {
  const digits = (from: number): number => {
    let end = from;
    while (isDigit(text[end]) || text[end] === '_') {
      end++;
    }
    return end;
  };
  let end = digits(start);
  if (text[end] === '.' && text[end + 1] !== '.' && !isWord(text[end + 1])) {
    return end + 1;
  }
  if (text[end] === '.' && isDigit(text[end + 1])) {
    end = digits(end + 1);
  }
  if (/^[eE][+-]/.test(text.slice(end, end + 2))) {
    end += 2;
  }
  return wordEnd(text, end);
}

export function lexRattle(text: string): ReferenceToken[] {
  const out: ReferenceToken[] = [];
  const push = (kind: Kind, start: number, end: number): void => {
    out.push({ kind, start, end, language: 'rattle' });
  };
  /** Where the next token starts, past space and comments, which are pushed if `keep`. */
  const skip = (from: number, keep: boolean): number => {
    let at = from;
    for (;;) {
      if (/^\s/.test(text.slice(at, at + 1))) {
        at++;
      } else if (text.startsWith('//', at) || text.startsWith('/*', at)) {
        const end = text[at + 1] === '/' ? lineEnd(text, at) : blockEnd(text, at, '/*', '*/');
        if (keep) {
          push('comment', at, end);
        }
        at = end;
      } else {
        return at;
      }
    }
  };
  const antt = (brace: number): number => {
    const end = lexAntt(text, brace + 1, true, out);
    return end;
  };

  let previous = '';
  let at = skip(0, true);
  while (at < text.length) {
    const here = text[at] ?? '';
    let end = at + 1;
    let word = here;
    if (here === '"' || here === "'") {
      const it = quoted(text, at);
      end = it.end;
      push(it.isLifetime ? 'lifetime' : 'string', at, end);
    } else if (isDigit(here)) {
      // After a field's dot only the digits are read.
      end = previous === '.' ? wordEnd(text, at) : numberEnd(text, at);
      if (previous !== '.') {
        push('number', at, end);
      }
    } else if (isWord(here)) {
      const raw = /^(?:b|c)?r(#*)"/.exec(text.slice(at, at + 40));
      const isLifetimeNext =
        text[at + 1] === "'" && isWord(text[at + 2]) && text[at + 3] !== "'";
      if (raw) {
        const close = `"${raw[1] ?? ''}`;
        const found = text.indexOf(close, at + raw[0].length);
        end = found < 0 ? text.length : found + close.length;
        push('string', at, end);
      } else if (
        (here === 'b' && (text[at + 1] === '"' || text[at + 1] === "'") && !isLifetimeNext) ||
        (here === 'c' && text[at + 1] === '"')
      ) {
        end = quoted(text, at + 1).end;
        push('string', at, end);
      } else {
        end = wordEnd(text, at);
        word = text.slice(at, end);
        if (word === 'r' && text[end] === '#' && isWord(text[end + 1])) {
          const rawEnd = wordEnd(text, end + 1);
          const inner = text.slice(end + 1, rawEnd);
          if (RATTLE_KEYWORDS.has(inner) && !NOT_RAW.has(inner)) {
            end = rawEnd;
            word = `r#${inner}`;
          }
        }
        // A macro's `$for` is its variable.
        const isKeyword = previous !== '$' && RATTLE_KEYWORDS.has(word);
        const next = skip(end, false);
        const second = wordEnd(text, next);
        const afterSecond = skip(second, false);
        const opensClause =
          CLAUSE_NAMES.has(word) &&
          (text[next] === '{' || (second > next && text[afterSecond] === '{')) &&
          /(?:^|\n)\s*$|[|)}>]\s+$/.test(text.slice(Math.max(0, at - 200), at));
        if ((isKeyword && CONTRACT_WORDS.has(word)) || opensClause) {
          push('contract', at, end);
          let cursor = skip(end, true);
          if (text[cursor] === '*' && word !== 'ghost') {
            cursor = skip(cursor + 1, true);
          }
          const nameEnd = wordEnd(text, cursor);
          if (nameEnd > cursor && /^\s*[{:=]/.test(text.slice(nameEnd, nameEnd + 40))) {
            push('name', cursor, nameEnd);
            cursor = skip(nameEnd, true);
          }
          let hasBlock = false;
          if (word === 'ghost') {
            while (text[cursor] === ':' || text[cursor] === '=') {
              const brace = skip(cursor + 1, true);
              if (text[brace] !== '{') {
                break;
              }
              cursor = skip(antt(brace), true);
              hasBlock = true;
            }
          }
          // After `ghost x: { ℕ }` the next brace is the function's body.
          end = text[cursor] === '{' && !hasBlock ? antt(cursor) : cursor;
          word = '}';
        } else if (word === 'prove' && /^!\s*\{/.test(text.slice(end, end + 40))) {
          end = antt(text.indexOf('{', end));
          word = '}';
        } else if (word === 'for' && text[next] === '"') {
          const quote = quoted(text, next).end;
          const brace = skip(quote, false);
          push('contract', at, end);
          push('string', next, quote);
          end = text[brace] === '{' ? antt(brace) : quote;
          word = '}';
        } else {
          push(isKeyword ? 'keyword' : 'name', at, end);
        }
      }
    } else if (text.startsWith('..', at)) {
      end = at + 2;
      word = '..';
    }
    previous = word;
    at = skip(end, true);
  }
  return out;
}

const ENDS_NAME = /[\s"(),.;@{}«»⦃⦄]/;
const NUMERAL =
  /^(?:0x[0-9a-fA-F]+(?:_[0-9a-fA-F]+)*|0o[0-7]+(?:_[0-7]+)*|0b[01]+(?:_[01]+)*|[0-9]+(?:_[0-9]+)*)$/;
const BYTE = /^b'(?:\\x[0-9a-fA-F]{2}|\\[\\"'nrt0]|[ -&(-[\]-~])'(?![^\s"(),.;@{}«»⦃⦄])/;

/** Reads AnTT from `start`, up to past the brace that closes it if `isEmbedded`. */
export function lexAntt(
  text: string,
  start: number,
  isEmbedded: boolean,
  out: ReferenceToken[],
): number {
  const push = (kind: Kind, from: number, to: number): void => {
    out.push({ kind, start: from, end: to, language: 'antt' });
  };
  let depth = 1;
  let at = start;
  while (at < text.length) {
    const here = text[at] ?? '';
    const before = at > start ? text[at - 1] : ' ';
    if (/\s/.test(here)) {
      at++;
    } else if (text.startsWith('{-', at)) {
      const end = blockEnd(text, at, '{-', '-}');
      push('comment', at, end);
      at = end;
    } else if (text.startsWith('--', at)) {
      const end = lineEnd(text, at);
      push('comment', at, end);
      at = end;
    } else if (here === '"') {
      const end = /^"(?:[^"\\\n]|\\[^\n])*"/.exec(text.slice(at, lineEnd(text, at)))?.[0].length ?? 0;
      if (end > 0) {
        push('string', at, at + end);
      }
      at += Math.max(end, 1);
    } else if (here === '{') {
      const isHole = text[at + 1] === '!' && before !== '.';
      if (isHole) {
        push('hole', at, at + 2);
      }
      depth++;
      at += isHole ? 2 : 1;
    } else if (here === '}') {
      depth--;
      at++;
      if (isEmbedded && depth === 0) {
        return at;
      }
    } else if (text.startsWith('!}', at)) {
      push('hole', at, at + 2);
      depth--;
      at += 2;
    } else if (here === '«') {
      const end = text.indexOf('»', at) + 1;
      push('name', at, end > 0 ? end : at + 1);
      at = end > 0 ? end : at + 1;
    } else if (before !== '.' && BYTE.test(text.slice(at, at + 12))) {
      const end = at + (BYTE.exec(text.slice(at, at + 12))?.[0].length ?? 1);
      push('number', at, end);
      at = end;
    } else if (ENDS_NAME.test(here)) {
      if (text.startsWith('..', at) && before !== '.' && text[at + 2] !== '.') {
        push('sign', at, at + 2);
        at++;
      }
      at++;
    } else {
      let end = at;
      while (end < text.length && !ENDS_NAME.test(text[end] ?? ' ') && !text.startsWith('!}', end)) {
        end++;
      }
      const word = text.slice(at, end);
      const next = text[end + 1];
      const isQualified =
        before === '.' || (text[end] === '.' && next !== undefined && (next === '«' || !ENDS_NAME.test(next)));
      if (isQualified) {
        // `package.` may begin a path, and a path's segments are told apart by its scope alone.
        if (word !== 'package') {
          push('name', at, end);
        }
      } else if (word.startsWith('?')) {
        push('hole', at, end);
      } else if (NUMERAL.test(word)) {
        push('number', at, end);
      } else if (ANTT_SIGNS.has(word)) {
        push('sign', at, end);
      } else {
        push(ANTT_WORDS.has(word) ? 'keyword' : 'name', at, end);
      }
      at = end;
    }
  }
  return text.length;
}
