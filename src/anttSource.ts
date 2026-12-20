// Finds the declarations of an .antt file by its text alone, for the outline.

export type DeclarationKind = 'mod' | 'data' | 'record' | 'function' | 'constructor' | 'field';

export interface Declaration {
  readonly kind: DeclarationKind;
  readonly name: string;
  /** Lines from 0. */
  readonly line: number;
  lastLine: number;
  readonly column: number;
  readonly children: Declaration[];
}

const name = String.raw`(?:(?![:=](?:\s|$))(?:«[^«»\s]+»|[^\s"(),.;@{}«»⦃⦄]+))`;
const marks = String.raw`(?:(?:pub|abbrev|unfoldable|instance|pattern|axiom)\s+)*`;
const BLOCK = new RegExp(String.raw`^(\s*)${marks}(mod|data|record)\s+(${name}(?:\.${name})*)`, 'u');
const SIGNATURE = new RegExp(String.raw`^(\s*)${marks}(${name}(?:\s+${name})*)(?:\s*[({⦃](?:(?!\s=\s).)*)?\s+:(?:\s|$)`, 'u');
const NOT_NAMES = new Set(
  'let in do elim open use from unfolding unfold where then if else λ = | : → ↦'.split(' '),
);

interface Open {
  readonly indent: number;
  readonly kind: DeclarationKind | 'mutual';
  readonly children: Declaration[];
  readonly close: (line: number) => void;
}

export function findDeclarations(text: string): Declaration[] {
  const lines = blankComments(text).split(/\r?\n/);
  const top: Declaration[] = [];
  const open: Open[] = [{ indent: -1, kind: 'mod', children: top, close: () => undefined }];
  let lastText = 0;

  lines.forEach((line, index) => {
    if (!line.trim()) {
      return;
    }
    const indent = line.search(/\S/);
    const block = BLOCK.exec(line);
    const signature = block ? null : SIGNATURE.exec(line);
    const isMutual = /^\s*mutual\s*$/.test(line);
    const isClause = !block && !signature && !isMutual && !/^\s*(?:open|use|from|unfolding|infix[lr]?|mod|ruleset)\s/.test(line);
    while (open.length > 1) {
      const last = open[open.length - 1];
      // A function's clauses stand under its signature, as far in as that.
      if (!last || last.indent < indent || (last.indent === indent && last.kind === 'function' && isClause)) {
        break;
      }
      open.pop()?.close(lastText);
    }
    lastText = index;
    const around = open[open.length - 1];
    if (!around) {
      return;
    }
    if (isMutual) {
      open.push({ indent, kind: 'mutual', children: around.children, close: () => undefined });
      return;
    }
    // What stands in a function's clauses is no declaration of the file.
    if ((!block && !signature) || around.kind === 'function' || around.kind === 'constructor' || around.kind === 'field') {
      return;
    }
    const names = block ? [block[3] ?? ''] : (signature?.[2] ?? '').split(/\s+/);
    if (names.some((it) => NOT_NAMES.has(it))) {
      return;
    }
    const kind: DeclarationKind = block
      ? (block[2] as DeclarationKind)
      : around.kind === 'data'
        ? 'constructor'
        : around.kind === 'record'
          ? 'field'
          : 'function';
    // A module without a name only binds what its declarations share, and a file's own `mod` line
    // is not closed by the unindented declarations below it.
    const isNameless = block !== null && block[3] === '_';
    const children: Declaration[] = isNameless ? around.children : [];
    const made = names.map((it) => {
      const column = line.indexOf(it, indent);
      return { kind, name: it, line: index, lastLine: index, column, children };
    });
    if (!isNameless) {
      around.children.push(...made);
    }
    open.push({
      indent,
      kind,
      children,
      close: (last) => made.forEach((it) => (it.lastLine = Math.max(it.line, last))),
    });
  });
  while (open.length > 1) {
    open.pop()?.close(lastText);
  }
  return top;
}

function blankComments(text: string): string {
  const tokens = /"(?:[^"\\\n]|\\.)*"|\{-|(?<![^\s"(),.;@{}»⦃⦄])--.*/g;
  const parts: string[] = [];
  let done = 0;
  for (let found = tokens.exec(text); found; found = tokens.exec(text)) {
    if (found[0].startsWith('"')) {
      continue;
    }
    let end = tokens.lastIndex;
    if (found[0] === '{-') {
      let depth = 1;
      while (end < text.length && depth > 0) {
        const pair = text.slice(end, end + 2);
        depth += pair === '{-' ? 1 : pair === '-}' ? -1 : 0;
        end += pair === '{-' || pair === '-}' ? 2 : 1;
      }
    }
    parts.push(text.slice(done, found.index), text.slice(found.index, end).replace(/[^\n\r]/g, ' '));
    done = end;
    tokens.lastIndex = end;
  }
  parts.push(text.slice(done));
  return parts.join('');
}
