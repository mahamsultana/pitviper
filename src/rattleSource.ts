// Finds the items of a .rt file, and the contracts of its functions, by the text alone. It needs no
// compiler, and it resolves no names: it is for an outline, and to look things up by name.

export type ItemKind = 'fn' | 'struct' | 'enum' | 'trait' | 'impl' | 'mod' | 'type' | 'const' | 'static' | 'macro';

export interface Item {
  readonly kind: ItemKind;
  /** For an `impl`, what stands between it and its body. */
  readonly name: string;
  /** Offsets. From the first doc comment or attribute to the end of the body. */
  readonly start: number;
  readonly end: number;
  readonly nameStart: number;
  readonly nameEnd: number;
  /** Where the body's `{` or the `;` stands, so that all of the contract is before it. */
  readonly headEnd: number;
  /** How many clauses the head has. */
  readonly clauses: number;
}

const CLAUSE = /(?:requires|ensures|ghost|always|canceled|panics_only_if|spec|total_if)\b/y;

/** The text with comments, strings and characters blanked out, so that offsets stay. */
export function mask(text: string): string {
  const tokens =
    /\/\/.*|\/\*|\{-|(?<![^\s(){}])--(?=\s).*|\b(?:br|cr|r)(#*)"[^]*?"\1(?!#)|"(?:[^"\\]|\\[^])*"|'(?:[^'\\\n]|\\(?:u\{[^}\n]*\}|x..|.))'/gu;
  const parts: string[] = [];
  let done = 0;
  for (let found = tokens.exec(text); found; found = tokens.exec(text)) {
    let end = tokens.lastIndex;
    if (found[0] === '/*' || found[0] === '{-') {
      end = endOfNested(text, found.index, found[0], found[0] === '/*' ? '*/' : '-}');
    }
    parts.push(text.slice(done, found.index), text.slice(found.index, end).replace(/[^\n\r]/g, ' '));
    done = end;
    tokens.lastIndex = end;
  }
  parts.push(text.slice(done));
  return parts.join('');
}

function endOfNested(text: string, start: number, open: string, close: string): number {
  let depth = 0;
  for (let at = start; at < text.length; ) {
    if (text.startsWith(open, at)) {
      depth++;
      at += 2;
    } else if (text.startsWith(close, at)) {
      at += 2;
      if (--depth === 0) {
        return at;
      }
    } else {
      at++;
    }
  }
  return text.length;
}

const ITEM =
  /(?:^[ \t]*|(?<=[{};][ \t]*))(?:(?:pub(?:\s*\([^)\n]*\))?|const|async|unsafe|final|safe|asm|extern)\s+)*(?:(fn|struct|enum|trait|mod|type|const|static)\s+(?:r#)?([A-Za-z_]\w*)|(impl)\b|macro_rules!\s*([A-Za-z_]\w*))/gm;

export function findItems(text: string): Item[] {
  const code = mask(text);
  const items: Item[] = [];
  for (const found of code.matchAll(ITEM)) {
    const [whole, word, plain, impl, macro] = found;
    const after = found.index + whole.length;
    const head = readHead(code, after);
    const kind = (impl ?? (macro ? 'macro' : word)) as ItemKind;
    const name = impl ? text.slice(after, head.end).replace(/\s+/g, ' ').trim() : (plain ?? macro ?? '');
    const nameStart = impl ? after - impl.length : after - name.length;
    items.push({
      kind,
      name: impl ? `impl ${name}`.replace('impl <', 'impl<') : name,
      start: startOfComments(text, found.index),
      end: code[head.end] === '{' ? closing(code, head.end) : Math.min(head.end + 1, text.length),
      nameStart,
      nameEnd: after,
      headEnd: head.end,
      clauses: head.clauses,
    });
  }
  return items;
}

/** Goes from an item's name to its body or its `;`, over the braces of its contract. */
function readHead(code: string, from: number): { end: number; clauses: number } {
  let clauses = 0;
  let isClause = false;
  let depth = 0;
  for (let at = from; at < code.length; at++) {
    const ch = code[at] ?? '';
    if (ch === '(' || ch === '[') {
      depth++;
    } else if (ch === ')' || ch === ']') {
      depth--;
    } else if (depth > 0) {
      continue;
    } else if (ch === ';' || ch === '}') {
      return { end: at, clauses };
    } else if (ch === '{') {
      if (!isClause) {
        return { end: at, clauses };
      }
      at = closing(code, at) - 1;
      // `ghost x: { T } = { v }`
      isClause = /^\s*=\s*\{/.test(code.slice(at + 1, at + 200));
    } else if (/[a-z]/.test(ch) && !/\w/.test(code[at - 1] ?? '')) {
      CLAUSE.lastIndex = at;
      const word = CLAUSE.exec(code)?.[0];
      if (word && /(?:^|[\n)}>])[ \t]*$/.test(code.slice(Math.max(0, at - 200), at))) {
        isClause = true;
        clauses++;
        at += word.length - 1;
      }
    }
  }
  return { end: code.length, clauses };
}

/** The offset behind the brace that closes the one at `open`. */
function closing(code: string, open: number): number {
  let depth = 0;
  for (let at = open; at < code.length; at++) {
    if (code[at] === '{') {
      depth++;
    } else if (code[at] === '}' && --depth === 0) {
      return at + 1;
    }
  }
  return code.length;
}

/** Back over the doc comments and the attributes that stand right above an item. */
function startOfComments(text: string, item: number): number {
  let start = item;
  while (start > 0) {
    const above = text.lastIndexOf('\n', start - 2) + 1;
    if (!/^[ \t]*(?:\/\/\/|#\[)/.test(text.slice(above, start))) {
      break;
    }
    start = above;
  }
  return start + (/^[ \t]*/.exec(text.slice(start, start + 200))?.[0].length ?? 0);
}

/** What a hover shows of a function: attributes, signature and contract, and apart from it the comment. */
export function describe(text: string, item: Item): { comment: string; head: string } {
  const lines = text.slice(item.start, item.headEnd).trimEnd().split(/\r?\n/);
  const indent = /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', item.start - 1) + 1, item.start + 1))?.[0] ?? '';
  const plain = lines.map((it) => (it.startsWith(indent) ? it.slice(indent.length) : it));
  const isComment = (line: string): boolean => /^\s*\/\/\//.test(line);
  return {
    comment: plain
      .filter(isComment)
      .map((it) => it.replace(/^\s*\/\/\/ ?/, ''))
      .join('\n'),
    head: plain.filter((it) => !isComment(it)).join('\n'),
  };
}
