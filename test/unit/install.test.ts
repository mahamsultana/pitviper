// The download of AnTT, from a server of the test's own, and the files of the tutorial.
import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { downloadedAntt, installAntt, libraryOf, RELEASE, type Release, writeTutorial } from '../../src/antt';
import { root } from '../support/tokenize';

function temporary(context: TestContext): string {
  // On macOS the folder for temporary files is behind a link, and libraryOf follows links.
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'pitviper-test-')));
  context.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

/** Writes the files that an install of AnTT has. */
function fill(folder: string, antt: string): void {
  mkdirSync(path.join(folder, 'bin'), { recursive: true });
  mkdirSync(path.join(folder, 'lib', 'src'), { recursive: true });
  writeFileSync(path.join(folder, 'bin', 'antt'), antt);
  writeFileSync(path.join(folder, 'lib', 'antt-project.json'), '{"name": "std"}');
  writeFileSync(path.join(folder, 'lib', 'src', 'Nat.antt'), '');
}

async function serve(context: TestContext): Promise<{ folder: string; release: Release }> {
  const folder = temporary(context);
  fill(path.join(folder, 'antt-new'), 'new');
  execFileSync('tar', ['-czf', 'antt.tar.gz', 'antt-new'], { cwd: folder });
  const archive = readFileSync(path.join(folder, 'antt.tar.gz'));
  const server = createServer((request, response) => {
    if (request.url === '/moved') {
      response.writeHead(302, { location: '/antt.tar.gz' }).end();
    } else if (request.url === '/slow') {
      response.writeHead(200, { 'content-length': archive.length }).write(archive.subarray(0, 10));
    } else if (request.url === '/antt.tar.gz') {
      response.writeHead(200, { 'content-length': archive.length }).end(archive);
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  const sha256 = createHash('sha256').update(archive).digest('hex');
  // GitHub, too, sends the download on to another address.
  return { folder, release: { url: `http://127.0.0.1:${port}/moved`, sha256, name: 'antt-new' } };
}

test('AnTT is downloaded, checked and unpacked, over an earlier one too', async (context) => {
  const { folder, release } = await serve(context);
  const home = path.join(folder, 'home');
  for (let time = 0; time < 2; time++) {
    const seen: number[] = [];
    const antt = await installAntt(release, home, (bytes, total) => seen.push(bytes / (total ?? 0)));
    assert.equal(antt, downloadedAntt(home, release));
    assert.equal(readFileSync(antt, 'utf8'), 'new');
    assert.equal(seen.at(-1), 1);
    assert.ok(libraryOf(antt));
    assert.deepEqual(readdirSync(home), ['antt-new']);
  }
});

test('a download that goes wrong leaves the earlier install as it was', async (context) => {
  const { folder, release } = await serve(context);
  const home = path.join(folder, 'home');
  const antt = downloadedAntt(home, release);
  fill(path.join(home, release.name), 'old');
  const fails = async (changed: Partial<Release>, reason: RegExp, signal?: AbortSignal): Promise<void> => {
    await assert.rejects(installAntt({ ...release, ...changed }, home, () => undefined, signal), reason);
    assert.equal(readFileSync(antt, 'utf8'), 'old');
    assert.deepEqual(readdirSync(home), [release.name]);
  };
  await fails({ sha256: '0'.repeat(64) }, /not the one that was published/);
  await fails({ url: release.url.replace('moved', 'nothing') }, /404/);
  await fails({ url: release.url.replace('moved', 'slow') }, /abort/i, AbortSignal.timeout(300));
});

test('the download that the extension names was published', () => {
  assert.match(RELEASE.sha256, /^[0-9a-f]{64}$/);
  assert.ok(RELEASE.url.endsWith(`/${RELEASE.name}/${RELEASE.name}-linux-x64.tar.gz`));
  // The same source as a build gets.
  const commit = /^commit=([0-9a-f]{40})$/m.exec(readFileSync(path.join(root, 'resources/setup-antt.sh'), 'utf8'))?.[1];
  assert.equal(RELEASE.name, `antt-${commit?.slice(0, 7)}`);
});

test('the library is found beside a download and above a build', (context) => {
  const folder = temporary(context);
  fill(folder, '');
  const build = path.join(folder, 'target', 'release');
  mkdirSync(build, { recursive: true });
  writeFileSync(path.join(build, 'antt'), '');
  const library = path.join(folder, 'lib');
  assert.equal(path.relative(libraryOf(path.join(folder, 'bin', 'antt')) ?? '', library), '');
  assert.equal(path.relative(libraryOf(path.join(build, 'antt')) ?? '', library), '');
  rmSync(path.join(library, 'src'), { recursive: true });
  assert.equal(libraryOf(path.join(build, 'antt')), undefined);
});

test('the tutorial is written once, and then kept', (context) => {
  const folder = temporary(context);
  const from = path.join(root, 'resources', 'tutorial');
  const project = path.join(folder, 'tutorial', 'antt-project.json');
  const write = (library: string): string => writeTutorial(from, path.join(folder, 'tutorial'), library);
  const mount = (): unknown => JSON.parse(readFileSync(project, 'utf8')).mounts.std;

  const lesson = write(path.join(folder, 'gone'));
  assert.ok(existsSync(lesson));
  writeFileSync(lesson, 'my proofs');
  // The library that it named is not there, and a new one is.
  assert.equal(write(folder), lesson);
  assert.equal(mount(), folder);
  assert.equal(readFileSync(lesson, 'utf8'), 'my proofs');
  write(path.join(folder, 'another'));
  assert.equal(mount(), folder);
});

test('the tutorial has an answer for each hole, and names the right keys', () => {
  const text = readFileSync(path.join(root, 'resources/tutorial/src/Lib.antt'), 'utf8');
  const answers = [...text.slice(text.indexOf('-- Answers')).matchAll(/^-- \d\. (.*)$/gm)].flatMap((it) =>
    (it[1] ?? '').split(', and then '),
  );
  assert.equal(text.match(/= \?$/gm)?.length, answers.length);
  const { keybindings } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).contributes;
  assert.equal(keybindings[0].key, 'alt+n');
  assert.equal(keybindings[0].mac, 'ctrl+alt+n');
  assert.ok(text.includes('with Alt+N (Control+Option+N on a Mac)'));
});
