// A stand-in for `antt lsp`, for the tests alone. They set rattle.anttPath to node, so the extension
// runs `node lsp` in this folder. It knows no AnTT. It declares the capabilities that upstream's
// antt/crates/antt-lsp/src/server.rs declares, and answers each request with something fixed.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const mode = path.join(__dirname, 'mode.txt');
const is = (name) => fs.existsSync(mode) && fs.readFileSync(mode, 'utf8').trim() === name;

if (is('exit')) {
  process.stderr.write('told to exit at once\n');
  process.exit(3);
}

const send = (message) => {
  const body = JSON.stringify({ jsonrpc: '2.0', ...message });
  process.stdout.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
};
const GOAL = '⊢ n ≡ n\nthe term in the hole does not fit';
const HOLE = '```antt\n⊢ n ≡ n\n```\n\ncontext:\n```antt\nn : ℕ\nh : n ≡ n\n```';
const range = (line, start, end) => ({
  start: { line, character: start },
  end: { line, character: end },
});
const texts = new Map();

const requests = {
  initialize: () => ({
    capabilities: {
      positionEncoding: 'utf-16',
      textDocumentSync: { openClose: true, change: 1, save: true },
      hoverProvider: true,
      definitionProvider: true,
      documentFormattingProvider: true,
      semanticTokensProvider: {
        legend: { tokenTypes: ['keyword', 'function', 'interval', 'cofibration', 'hole'], tokenModifiers: [] },
        full: true,
      },
    },
    serverInfo: { name: 'antt', version: 'fake' },
  }),
  shutdown: () => null,
  'textDocument/hover': ({ textDocument, position }) => ({
    contents: {
      kind: 'markdown',
      value:
        texts.get(textDocument.uri)?.split('\n')[position.line]?.[position.character] === '?'
          ? HOLE
          : `fake hover from ${process.pid}`,
    },
  }),
  'textDocument/definition': ({ textDocument }) => ({ uri: textDocument.uri, range: range(0, 0, 1) }),
  'textDocument/formatting': () => [{ range: range(0, 0, 0), newText: '-- formatted\n' }],
  'textDocument/semanticTokens/full': () => ({ data: [0, 0, 1, 4, 0] }),
};

function analyze(uri, text) {
  texts.set(uri, text);
  if (is('crash once')) {
    fs.rmSync(mode);
    process.exit(1);
  }
  if (text.includes('CRASH')) {
    process.exit(1);
  }
  const diagnostics = text.split('\n').flatMap((line, index) => {
    const at = line.indexOf('?');
    return at < 0 ? [] : [{ range: range(index, at, at + 1), severity: 3, source: 'antt', code: 'Goal', message: GOAL }];
  });
  send({ method: 'textDocument/publishDiagnostics', params: { uri, diagnostics } });
}

const notifications = {
  exit: () => process.exit(0),
  'textDocument/didOpen': ({ textDocument }) => analyze(textDocument.uri, textDocument.text),
  'textDocument/didChange': ({ textDocument, contentChanges }) =>
    analyze(textDocument.uri, contentChanges[contentChanges.length - 1].text),
};

let pending = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  pending = Buffer.concat([pending, chunk]);
  for (;;) {
    const head = pending.indexOf('\r\n\r\n');
    const length = head < 0 ? undefined : /Content-Length: (\d+)/i.exec(pending.toString('ascii', 0, head));
    if (!length || pending.length < head + 4 + Number(length[1])) {
      return;
    }
    const end = head + 4 + Number(length[1]);
    const message = JSON.parse(pending.toString('utf8', head + 4, end));
    pending = pending.subarray(end);
    if (is('silent')) {
      continue;
    }
    if (message.id !== undefined && message.method) {
      const answer = requests[message.method];
      send(
        answer
          ? { id: message.id, result: answer(message.params) }
          : { id: message.id, error: { code: -32601, message: `no method ${message.method}` } },
      );
    } else {
      notifications[message.method]?.(message.params);
    }
  }
});
process.stdin.on('end', () => process.exit(0));
