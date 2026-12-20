// "Set Up AnTT": builds `antt` from Rattle's repository in a terminal that the user sees, after
// saying what it will do, and then points rattle.anttPath at it.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';

const FOLDER = '.pitviper';
const REPOSITORY = 'https://github.com/anthropics/rattle';
const TASK = 'pitviper.setup';
const WSL = 'ms-vscode-remote.remote-wsl';

export const builtAntt = (home: string): string =>
  path.join(home, FOLDER, 'rattle', 'antt', 'target', 'release', 'antt');

export async function setUpAntt(context: vscode.ExtensionContext): Promise<void> {
  if (process.platform === 'win32') {
    await offerWsl();
    return;
  }
  if (!vscode.workspace.isTrusted) {
    void vscode.window.showWarningMessage('Trust this workspace first. Setting up AnTT runs programs.');
    return;
  }
  const built = builtAntt(homedir());
  if (existsSync(built)) {
    const use = 'Use It';
    const again = 'Build Again';
    const choice = await vscode.window.showInformationMessage(`AnTT is already built at ${built}.`, use, again);
    if (choice === use) {
      await useAntt(built);
    }
    if (choice !== again) {
      return;
    }
  } else if (!(await agrees())) {
    return;
  }
  await buildAntt(context);
}

/** Runs the script in a terminal, and uses what it built. It says whether that went well. */
export async function buildAntt(context: vscode.ExtensionContext): Promise<boolean> {
  const built = builtAntt(homedir());
  const script = path.join(context.extensionPath, 'resources', 'setup-antt.sh');
  const task = new vscode.Task(
    { type: TASK },
    vscode.TaskScope.Global,
    'Set Up AnTT',
    'Pitviper',
    new vscode.ProcessExecution('bash', [script, path.join(homedir(), FOLDER)]),
  );
  task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, clear: true };
  const code = await runTask(task);
  if (code === 0 && existsSync(built)) {
    await useAntt(built);
    void vscode.window.showInformationMessage('AnTT is ready. Open an .antt file to use it.');
    return true;
  }
  void vscode.window.showErrorMessage('AnTT was not built. The terminal says why. You can run the command again.');
  return false;
}

/** The exit code, or nothing if the terminal was closed. */
function runTask(task: vscode.Task): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    // First the listeners: a task can end before `executeTask` says that it has started.
    const isOurs = (it: vscode.TaskExecution): boolean => it.task.definition.type === TASK;
    const listeners = vscode.Disposable.from(
      vscode.tasks.onDidEndTaskProcess((event) => isOurs(event.execution) && finish(event.exitCode)),
      // A program that can't start has no process, so this alone comes.
      vscode.tasks.onDidEndTask((event) => isOurs(event.execution) && setTimeout(finish, 1000)),
    );
    const finish = (code?: number): void => {
      listeners.dispose();
      resolve(code);
    };
    vscode.tasks.executeTask(task).then(undefined, (error: unknown) => {
      listeners.dispose();
      reject(error instanceof Error ? error : new Error(String(error)));
    });
  });
}

async function agrees(): Promise<boolean> {
  const build = 'Build AnTT';
  const platform =
    process.platform === 'linux' && process.arch === 'x64'
      ? ''
      : "\n\nAnTT's authors have tested it on x86-64 Linux only. On this system the build may fail.";
  const detail =
    `This downloads ${REPOSITORY} and builds it in ~/${FOLDER}. If rustup is missing, Rust is installed in that folder too, and nowhere else.\n\n` +
    'It takes 15 to 30 minutes, 9 GB of memory and 3 GB of disk space. You need git, curl and a C compiler. ' +
    `To undo it, delete ~/${FOLDER}.${platform}`;
  return (await vscode.window.showInformationMessage('Build AnTT from source?', { modal: true, detail }, build)) === build;
}

async function useAntt(file: string): Promise<void> {
  await vscode.workspace
    .getConfiguration('rattle')
    .update('anttPath', file, vscode.ConfigurationTarget.Global);
}

async function offerWsl(): Promise<void> {
  const isThere = vscode.extensions.getExtension(WSL) !== undefined;
  const action = isThere ? 'Open a WSL Window' : 'Get the WSL Extension';
  const choice = await vscode.window.showInformationMessage(
    'AnTT needs Linux. On Windows it runs in WSL.',
    {
      modal: true,
      detail:
        'Open a VS Code window in WSL, install this extension there, and run "Rattle: Set Up AnTT" again. ' +
        'If you have no WSL yet, run "wsl --install" in a terminal first.',
    },
    action,
  );
  if (choice === action) {
    await (isThere
      ? vscode.commands.executeCommand('remote-wsl.connectInNewWindow')
      : vscode.commands.executeCommand('workbench.extensions.search', `@id:${WSL}`));
  }
}
