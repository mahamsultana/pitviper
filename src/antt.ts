// Downloads a built AnTT, finds the library that belongs to one, and writes the tutorial that uses it.
// It uses nothing of VS Code, so that it can be tested alone.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import * as path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';

export interface Release {
  readonly url: string;
  /** Of the archive. Nothing is unpacked that differs from what was published. */
  readonly sha256: string;
  /** The folder in the archive, and where it is installed. */
  readonly name: string;
}

/** What .github/workflows/antt.yml built and published, for x86-64 Linux. */
export const RELEASE: Release = {
  url: 'https://github.com/mahamsultana/pitviper/releases/download/antt-3237c14/antt-3237c14-linux-x64.tar.gz',
  sha256: '090f35e750bf71fed66cf2049dd809c2fad53616bd15f15ee72a97aa7e2a9558',
  name: 'antt-3237c14',
};

export const downloadedAntt = (folder: string, release = RELEASE): string =>
  path.join(folder, release.name, 'bin', 'antt');

/**
 * Downloads, checks and unpacks the release in `folder`, and gives the executable. It all happens in a
 * folder beside the final one. So a failure leaves nothing behind, and an earlier install in place.
 */
export async function installAntt(
  release: Release,
  folder: string,
  onProgress: (bytes: number, total: number | undefined) => void,
  signal?: AbortSignal,
): Promise<string> {
  mkdirSync(folder, { recursive: true });
  const work = mkdtempSync(path.join(folder, '.download-'));
  try {
    const response = await fetch(release.url, signal ? { signal } : {});
    if (!response.ok || !response.body) {
      throw new Error(`the server answered ${response.status} ${response.statusText}`.trim());
    }
    const total = Number(response.headers.get('content-length')) || undefined;
    const archive = path.join(work, 'antt.tar.gz');
    const hash = createHash('sha256');
    let bytes = 0;
    await pipeline(
      Readable.fromWeb(response.body),
      async function* (chunks: AsyncIterable<Uint8Array>) {
        for await (const chunk of chunks) {
          hash.update(chunk);
          bytes += chunk.length;
          onProgress(bytes, total);
          yield chunk;
        }
      },
      createWriteStream(archive),
      signal ? { signal } : {},
    );
    if (hash.digest('hex') !== release.sha256) {
      throw new Error('the file is not the one that was published, so it was deleted');
    }
    await promisify(execFile)('tar', ['-xzf', 'antt.tar.gz'], { cwd: work });
    signal?.throwIfAborted();
    const target = path.join(folder, release.name);
    rmSync(target, { recursive: true, force: true });
    renameSync(path.join(work, release.name), target);
    return downloadedAntt(folder, release);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** The library that came with this `antt`: beside it in a download, and above it in a build. */
export function libraryOf(antt: string): string | undefined {
  const folder = path.dirname(realpathSync(antt));
  return [path.join(folder, '..', 'lib'), path.join(folder, '..', '..', 'lib')].find(
    (it) => existsSync(path.join(it, 'antt-project.json')) && existsSync(path.join(it, 'src', 'Nat.antt')),
  );
}

/** Writes what is missing, and gives the lesson. What the user has written stays. */
export function writeTutorial(from: string, folder: string, library: string): string {
  const lesson = path.join(folder, 'src', 'Lib.antt');
  mkdirSync(path.dirname(lesson), { recursive: true });
  if (!existsSync(lesson)) {
    copyFileSync(path.join(from, 'src', 'Lib.antt'), lesson);
  }
  const project = path.join(folder, 'antt-project.json');
  // An older one may name a library that is gone.
  if (!existsSync(project) || !existsSync(mountOf(project) ?? '')) {
    writeFileSync(project, `${JSON.stringify({ name: 'tutorial', mounts: { std: library } }, undefined, 2)}\n`);
  }
  return lesson;
}

function mountOf(project: string): string | undefined {
  try {
    const { mounts } = JSON.parse(readFileSync(project, 'utf8')) as { mounts?: { std?: unknown } };
    return typeof mounts?.std === 'string' ? mounts.std : undefined;
  } catch {
    return undefined;
  }
}
