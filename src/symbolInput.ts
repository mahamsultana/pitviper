// Typing `\to` for →: a list while you type, a replacement when you are done, and a hover that
// tells how a symbol is typed.
import * as vscode from 'vscode';
import { finished, nameBefore, namesOf } from './symbols';

const LANGUAGES = ['antt', 'rattle'];

const isOn = (): boolean =>
  vscode.workspace.getConfiguration('rattle').get<boolean>('symbolInput', true);

export function registerSymbolInput(): vscode.Disposable {
  return vscode.Disposable.from(
    vscode.languages.registerCompletionItemProvider(LANGUAGES, { provideCompletionItems: complete }, '\\'),
    vscode.languages.registerHoverProvider(LANGUAGES, { provideHover: tell }),
    vscode.workspace.onDidChangeTextDocument((change) => void replace(change)),
  );
}

function complete(
  document: vscode.TextDocument,
  position: vscode.Position,
): vscode.CompletionItem[] | undefined {
  const typed = isOn() ? nameBefore(document.lineAt(position).text.slice(0, position.character)) : undefined;
  if (typed === undefined) {
    return undefined;
  }
  const range = new vscode.Range(position.translate(0, -typed.length), position);
  const item = (name: string, shown: string, text: string | vscode.SnippetString): vscode.CompletionItem => {
    const made = new vscode.CompletionItem(
      { label: `\\${name}`, detail: `   ${shown}` },
      vscode.CompletionItemKind.Text,
    );
    made.insertText = text;
    made.filterText = `\\${name}`;
    made.range = range;
    return made;
  };
  const items = [
    item('inst', '⦃ ⦄', new vscode.SnippetString('⦃$1⦄$0')),
    ...[...namesOf].flatMap(([symbol, names]) => names.map((name) => item(name, symbol, symbol))),
  ];
  // The table has the common symbols first.
  items.forEach((it, index) => (it.sortText = String(index).padStart(4, '0')));
  return items;
}

function tell(document: vscode.TextDocument, position: vscode.Position): vscode.Hover | undefined {
  const line = document.lineAt(position).text;
  // Some symbols, such as 𝓜, take two units of the line.
  const at = /[\uDC00-\uDFFF]/.test(line[position.character] ?? '') ? position.character - 1 : position.character;
  const symbol = String.fromCodePoint(line.codePointAt(at) ?? 0);
  const names = namesOf.get(symbol);
  if (!names || !isOn()) {
    return undefined;
  }
  const text = new vscode.MarkdownString(`${symbol}  Type ${names.map((it) => `\`\\${it}\``).join(' or ')}`);
  return new vscode.Hover(text, new vscode.Range(position.line, at, position.line, at + symbol.length));
}

async function replace(change: vscode.TextDocumentChangeEvent): Promise<void> {
  const { document, contentChanges, reason } = change;
  const [only] = contentChanges;
  const editor = vscode.window.activeTextEditor;
  if (
    !only ||
    contentChanges.length > 1 ||
    reason !== undefined || // Undo has to bring back what was typed.
    editor?.document !== document ||
    !LANGUAGES.includes(document.languageId) ||
    // One key: a character, a pair of brackets, or a new line with its indentation.
    !/^(?:\r?\n\s*|\P{L}\P{L}?|\p{L})$/u.test(only.text) ||
    !isOn()
  ) {
    return;
  }
  const { line, character } = only.range.start;
  // While this waited, another key may have come, and then the edit is refused.
  for (let tries = 0; tries < 5; tries++) {
    const now = document.lineAt(line).text;
    const found = finished(now.slice(0, character), only.text);
    if (!found) {
      return;
    }
    const range = new vscode.Range(line, found.start, line, found.end);
    if (await editor.edit((edit) => edit.replace(range, found.symbol))) {
      return;
    }
  }
}
