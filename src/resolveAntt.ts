// Finds the `antt` executable. It uses nothing of VS Code, so that it can be tested alone.
import { constants, accessSync, statSync } from 'node:fs';
import * as path from 'node:path';

export interface Surroundings {
  readonly platform: NodeJS.Platform;
  readonly home: string;
  /** The value of PATH. */
  readonly searchPath: string;
  /** Where a relative path in the setting starts. */
  readonly folder: string | undefined;
  readonly isExecutable: (file: string) => boolean;
}

export type Resolution =
  | { readonly kind: 'found'; readonly file: string }
  | { readonly kind: 'missing'; readonly reason: string };

/**
 * It looks the file up before anything is spawned. So a missing one gives a plain message, and on
 * Windows a program that lies in the working folder is never picked up by its name.
 */
export function resolveAntt(setting: string, around: Surroundings): Resolution {
  const flavor = around.platform === 'win32' ? path.win32 : path.posix;
  const configured = setting.trim() || 'antt';
  const missing = (reason: string): Resolution => ({ kind: 'missing', reason });
  const pick = (file: string): string | undefined =>
    candidates(file, around.platform).find(around.isExecutable);

  const isHome = configured === '~' || /^~[\\/]/.test(configured);
  const expanded = isHome ? flavor.join(around.home, configured.slice(1)) : configured;

  if (!/[\\/]/.test(expanded)) {
    for (const folder of around.searchPath.split(flavor.delimiter)) {
      // An empty or a relative entry means the working folder, which may be anyone's.
      if (flavor.isAbsolute(folder)) {
        const file = pick(flavor.join(folder, expanded));
        if (file !== undefined) {
          return { kind: 'found', file };
        }
      }
    }
    return missing(`\`${expanded}\` is not on PATH`);
  }

  let absolute = expanded;
  if (!flavor.isAbsolute(expanded)) {
    if (around.folder === undefined) {
      return missing(`\`${expanded}\` is a relative path, and no folder is open`);
    }
    absolute = flavor.join(around.folder, expanded);
  }
  const file = pick(absolute);
  return file === undefined
    ? missing(`\`${absolute}\` is not an executable file`)
    : { kind: 'found', file };
}

function candidates(file: string, platform: NodeJS.Platform): string[] {
  if (platform !== 'win32') {
    return [file];
  }
  // Node starts no .cmd or .bat file without a shell, and a shell would read the path as code.
  return /\.(?:exe|com)$/i.test(file) ? [file] : [`${file}.exe`];
}

export function isExecutableFile(file: string): boolean {
  try {
    if (!statSync(file).isFile()) {
      return false;
    }
    accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
