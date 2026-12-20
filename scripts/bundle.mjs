// Bundles the extension into dist/. With --tests it bundles the tests into out/ instead.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { build, context } from 'esbuild';

const shared = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  logLevel: 'warning',
  sourcemap: true,
};

/** The licenses of the packages that are in the bundle, which ask to be passed on with it. */
function notices(inputs) {
  const folders = inputs.map((it) => /^.*node_modules\/(?:@[^/]+\/)?[^/]+/.exec(it)?.[0]).filter(Boolean);
  return [...new Set(folders)]
    .sort()
    .map((folder) => {
      const { name, version } = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'));
      const file = readdirSync(folder).find((it) => /^licen[cs]e/i.test(it));
      if (!file) {
        throw new Error(`${name} has no license file`);
      }
      return `${name} ${version}\n\n${readFileSync(path.join(folder, file), 'utf8').trim()}\n`;
    })
    .join(`\n${'-'.repeat(72)}\n\n`);
}

if (process.argv.includes('--tests')) {
  await build({
    ...shared,
    entryPoints: {
      'unit.test': 'test/unit/index.ts',
      integration: 'test/integration/suite.ts',
      real: 'test/integration/real.ts',
      tutorial: 'test/integration/tutorial.ts',
      runIntegration: 'test/integration/run.ts',
      sweep: 'test/support/sweep.ts',
    },
    outdir: 'out',
    // Left out of the bundles, since they find files of their own beside themselves.
    external: ['vscode', 'vscode-oniguruma', 'vscode-textmate', '@vscode/test-electron'],
  });
} else {
  const options = {
    ...shared,
    entryPoints: ['src/extension.ts'],
    outfile: 'dist/extension.js',
    external: ['vscode'],
    minify: !process.argv.includes('--watch'),
  };
  if (process.argv.includes('--watch')) {
    await (await context(options)).watch();
  } else {
    const { metafile } = await build({ ...options, metafile: true });
    writeFileSync('dist/THIRD_PARTY_NOTICES.txt', notices(Object.keys(metafile.inputs)));
  }
}
