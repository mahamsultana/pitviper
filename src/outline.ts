// Outlines for both languages, and for .rt files hover and go to definition. All of it goes by the
// text: no compiler runs, and names are matched by their spelling alone.
import * as vscode from 'vscode';
import { type Declaration, type DeclarationKind, findDeclarations } from './anttSource';
import { type Item, type ItemKind, describe, findItems } from './rattleSource';

const EXCLUDED = '**/{target,node_modules,bazel-*,.git}/**';
const MAX_FILES = 20_000;
/** A hover with more functions than this says how many are left. */
const MAX_SHOWN = 3;
const MAX_LINES = 60;

const rattleKinds: Record<ItemKind, vscode.SymbolKind> = {
  fn: vscode.SymbolKind.Function,
  struct: vscode.SymbolKind.Struct,
  enum: vscode.SymbolKind.Enum,
  trait: vscode.SymbolKind.Interface,
  impl: vscode.SymbolKind.Class,
  mod: vscode.SymbolKind.Module,
  type: vscode.SymbolKind.TypeParameter,
  const: vscode.SymbolKind.Constant,
  static: vscode.SymbolKind.Variable,
  macro: vscode.SymbolKind.Operator,
};

const anttKinds: Record<DeclarationKind, vscode.SymbolKind> = {
  mod: vscode.SymbolKind.Module,
  data: vscode.SymbolKind.Enum,
  record: vscode.SymbolKind.Struct,
  function: vscode.SymbolKind.Function,
  constructor: vscode.SymbolKind.EnumMember,
  field: vscode.SymbolKind.Field,
};

interface Place {
  readonly uri: vscode.Uri;
  readonly kind: ItemKind;
  readonly range: vscode.Range;
  /** The `impl`, `trait` or `mod` that it is in. */
  readonly around: string;
  readonly comment: string;
  readonly head: string;
}

export function registerOutline(output: vscode.LogOutputChannel): vscode.Disposable {
  const index = new Index(output);
  return vscode.Disposable.from(
    index,
    vscode.languages.registerDocumentSymbolProvider('rattle', { provideDocumentSymbols: rattleSymbols }),
    vscode.languages.registerDocumentSymbolProvider('antt', { provideDocumentSymbols: anttSymbols }),
    vscode.languages.registerHoverProvider('rattle', {
      provideHover: (document, position) => hover(index, document, position),
    }),
    vscode.languages.registerDefinitionProvider('rattle', {
      provideDefinition: async (document, position) => {
        const asked = nameAt(document, position);
        const found = asked ? await index.find(document, asked) : [];
        return found.map((it) => new vscode.Location(it.uri, it.range));
      },
    }),
  );
}

function rattleSymbols(document: vscode.TextDocument): vscode.DocumentSymbol[] {
  const top: vscode.DocumentSymbol[] = [];
  const open: { end: number; symbol: vscode.DocumentSymbol }[] = [];
  for (const item of findItems(document.getText())) {
    while ((open[open.length - 1]?.end ?? Infinity) <= item.start) {
      open.pop();
    }
    const symbol = new vscode.DocumentSymbol(
      item.name,
      item.clauses > 0 ? `${item.clauses} contract clause${item.clauses === 1 ? '' : 's'}` : '',
      rattleKinds[item.kind],
      new vscode.Range(document.positionAt(item.start), document.positionAt(item.end)),
      new vscode.Range(document.positionAt(item.nameStart), document.positionAt(item.nameEnd)),
    );
    (open[open.length - 1]?.symbol.children ?? top).push(symbol);
    open.push({ end: item.end, symbol });
  }
  return top;
}

function anttSymbols(document: vscode.TextDocument): vscode.DocumentSymbol[] {
  const convert = (it: Declaration): vscode.DocumentSymbol => {
    const symbol = new vscode.DocumentSymbol(
      it.name,
      '',
      anttKinds[it.kind],
      new vscode.Range(it.line, 0, it.lastLine, document.lineAt(it.lastLine).text.length),
      new vscode.Range(it.line, it.column, it.line, it.column + it.name.length),
    );
    symbol.children = it.children.map(convert);
    return symbol;
  };
  return findDeclarations(document.getText()).map(convert);
}

interface Asked {
  readonly name: string;
  /** `Vec` in `Vec::new`. */
  readonly qualifier: string | undefined;
  readonly range: vscode.Range;
  readonly isCall: boolean;
}

function nameAt(document: vscode.TextDocument, position: vscode.Position): Asked | undefined {
  const range = document.getWordRangeAtPosition(position, /[A-Za-z_]\w*/);
  if (!range) {
    return undefined;
  }
  const line = document.lineAt(position).text;
  const before = line.slice(0, range.start.character);
  const after = line.slice(range.end.character);
  return {
    name: document.getText(range),
    qualifier: /([A-Za-z_]\w*)(?:::<[^()]*>)?::$/.exec(before)?.[1],
    range,
    isCall: /^\s*(?:::<.*>)?\s*\(/.test(after) || /^\s*<.*\(/.test(after) || /\bfn\s+$/.test(before),
  };
}

async function hover(
  index: Index,
  document: vscode.TextDocument,
  position: vscode.Position,
): Promise<vscode.Hover | undefined> {
  const asked = nameAt(document, position);
  if (!asked?.isCall) {
    return undefined;
  }
  const found = (await index.find(document, asked)).filter((it) => it.kind === 'fn');
  if (found.length === 0) {
    return undefined;
  }
  const texts = found.slice(0, MAX_SHOWN).map((it) => {
    const text = new vscode.MarkdownString();
    const lines = it.head.split('\n');
    const shown = lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES), '…'] : lines;
    text.appendCodeblock(shown.join('\n'), 'rattle');
    if (it.comment) {
      text.appendText(it.comment);
    }
    const place = `${vscode.workspace.asRelativePath(it.uri)}:${it.range.start.line + 1}`;
    text.appendMarkdown('\n\n');
    text.appendText(it.around ? `${it.around}, ${place}` : place);
    return text;
  });
  if (found.length > 1) {
    const more = found.length > MAX_SHOWN ? ` The first ${MAX_SHOWN} are shown.` : '';
    texts.push(new vscode.MarkdownString(`${found.length} functions have this name.${more}`));
  }
  return new vscode.Hover(texts, asked.range);
}

/** The named items of the workspace's .rt files. It reads them when first asked. */
class Index implements vscode.Disposable {
  private readonly files = new Map<string, Map<string, Place[]>>();
  private loading: Promise<void> | undefined;
  private readonly watcher = vscode.workspace.createFileSystemWatcher('**/*.rt');

  constructor(private readonly output: vscode.LogOutputChannel) {
    const reload = (uri: vscode.Uri): void => {
      if (this.loading) {
        this.loading = this.loading.then(() => this.read(uri));
      }
    };
    this.watcher.onDidChange(reload);
    this.watcher.onDidCreate(reload);
    this.watcher.onDidDelete((uri) => this.files.delete(uri.toString()));
  }

  dispose(): void {
    this.watcher.dispose();
  }

  /** What has this name: in this file if there is such a thing, and else in the workspace. */
  async find(document: vscode.TextDocument, asked: Asked): Promise<Place[]> {
    const narrow = (all: Place[]): Place[] => {
      const { qualifier } = asked;
      const fitting = all.filter(
        (it) => qualifier !== undefined && new RegExp(`\\b${qualifier}\\b`).test(it.around),
      );
      return fitting.length > 0 ? fitting : all;
    };
    const here = places(document.uri, document.getText()).get(asked.name);
    if (here) {
      return narrow(here);
    }
    this.loading ??= this.load();
    await this.loading;
    return narrow([...this.files.values()].flatMap((it) => it.get(asked.name) ?? []));
  }

  private async load(): Promise<void> {
    const started = Date.now();
    const uris = await vscode.workspace.findFiles('**/*.rt', EXCLUDED, MAX_FILES);
    const queue = [...uris];
    const work = async (): Promise<void> => {
      for (let uri = queue.pop(); uri; uri = queue.pop()) {
        await this.read(uri);
      }
    };
    await Promise.all(Array.from({ length: 16 }, work));
    this.output.info(`Read ${uris.length} .rt files in ${Date.now() - started} ms`);
  }

  private async read(uri: vscode.Uri): Promise<void> {
    try {
      const bytes = await vscode.workspace.fs.readFile(uri);
      this.files.set(uri.toString(), places(uri, new TextDecoder().decode(bytes)));
    } catch (error) {
      this.files.delete(uri.toString());
      this.output.debug(`${uri.fsPath}: ${String(error)}`);
    }
  }
}

function places(uri: vscode.Uri, text: string): Map<string, Place[]> {
  const lineStarts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) {
    lineStarts.push(at + 1);
  }
  let line = 0;
  const position = (offset: number): vscode.Position => {
    while ((lineStarts[line + 1] ?? Infinity) <= offset) {
      line++;
    }
    return new vscode.Position(line, offset - (lineStarts[line] ?? 0));
  };

  const found = new Map<string, Place[]>();
  const open: Item[] = [];
  for (const item of findItems(text)) {
    while ((open[open.length - 1]?.end ?? Infinity) <= item.start) {
      open.pop();
    }
    const around = open[open.length - 1];
    if (item.kind !== 'impl') {
      const place: Place = {
        uri,
        kind: item.kind,
        range: new vscode.Range(position(item.nameStart), position(item.nameEnd)),
        around: around ? (around.kind === 'impl' ? around.name : `${around.kind} ${around.name}`) : '',
        ...describe(text, item),
      };
      found.set(item.name, [...(found.get(item.name) ?? []), place]);
    }
    open.push(item);
  }
  return found;
}
