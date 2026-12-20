// npm run sweep -- FOLDER [--part I/N] [--every K] [--show COUNT]
//
// Compares the grammars with the reference lexer on every .rt and .antt file below a folder, such as
// a checkout of https://github.com/anthropics/rattle. It is not part of `npm test`, since the files
// are not in this repository.
import { readFileSync, readdirSync } from 'node:fs';
import * as path from 'node:path';
import { compare } from './compare';

function* sources(folder: string): Generator<string> {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      yield* sources(full);
    } else if (entry.isFile() && /\.(?:rt|antt)$/.test(entry.name)) {
      yield full;
    }
  }
}

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index < 0 ? fallback : (process.argv[index + 1] ?? fallback);
}

async function main(): Promise<void> {
  const folder = process.argv[2];
  if (!folder) {
    throw new Error('usage: npm run sweep -- FOLDER [--part I/N] [--every K] [--show COUNT]');
  }
  const [part = 0, parts = 1] = option('--part', '0/1').split('/').map(Number);
  const every = Number(option('--every', '1'));
  const show = Number(option('--show', '40'));
  const only = option('--only', '');
  const files = [...sources(folder)]
    .filter((it) => it.endsWith(only))
    .filter((_, index) => index % every === 0)
    .filter((_, index) => index % parts === part);

  const total = { files: 0, tokens: 0, different: 0, wrongFiles: 0, unclosed: 0 };
  let shown = 0;
  for (const file of files) {
    const language = file.endsWith('.rt') ? 'rattle' : 'antt';
    const { differences, depth, compared } = await compare(language, readFileSync(file, 'utf8'));
    total.files++;
    total.tokens += compared;
    total.different += differences.length;
    total.wrongFiles += differences.length > 0 ? 1 : 0;
    total.unclosed += depth > 1 ? 1 : 0;
    const [first] = differences;
    if ((first || depth > 1) && shown < show) {
      shown++;
      const where = path.relative(folder, file);
      console.log(
        first
          ? `${where}:${first.line}:${first.column} ${JSON.stringify(first.text)} is ${first.expected}, got ${first.scopes}`
          : `${where}: ${depth - 1} rules still open at the end`,
      );
    }
  }
  console.log(JSON.stringify(total));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
