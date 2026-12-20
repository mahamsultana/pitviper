// Runs suite.ts in a real VS Code, with a profile of its own and no other extensions.
//
// It downloads a VS Code the first time. To use an installed one, set VSCODE_PATH to its executable.
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { runTests } from '@vscode/test-electron';

async function main(): Promise<void> {
  const root = process.cwd();
  const temporary = mkdtempSync(path.join(tmpdir(), 'rattle-vscode-'));
  const workspace = path.join(temporary, 'workspace');
  cpSync(path.join(root, 'test/integration/workspace'), workspace, { recursive: true });
  cpSync(path.join(root, 'samples/antt/Holes.antt'), path.join(workspace, 'Holes.antt'));
  cpSync(path.join(root, 'samples/antt/Toy.antt'), path.join(workspace, 'Toy.antt'));
  cpSync(path.join(root, 'samples/rattle/chunks.rt'), path.join(workspace, 'chunks.rt'));

  // A VS Code that runs these tests from its own terminal would pass on that it is Node.
  delete process.env['ELECTRON_RUN_AS_NODE'];
  const installed = process.env['VSCODE_PATH'];
  try {
    await runTests({
      ...(installed ? { vscodeExecutablePath: installed } : {}),
      extensionDevelopmentPath: root,
      extensionTestsPath: path.join(root, 'out/integration.js'),
      extensionTestsEnv: {
        RATTLE_TEST_NODE: process.execPath,
        RATTLE_TEST_ONLY: process.env['RATTLE_TEST_ONLY'] ?? '',
      },
      launchArgs: [
        workspace,
        '--disable-extensions',
        '--disable-workspace-trust',
        '--skip-welcome',
        '--skip-release-notes',
        `--user-data-dir=${path.join(temporary, 'user')}`,
        `--extensions-dir=${path.join(temporary, 'extensions')}`,
      ],
    });
  } finally {
    rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
