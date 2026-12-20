import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Surroundings, isExecutableFile, resolveAntt } from '../../src/resolveAntt';

function around(files: string[], more: Partial<Surroundings> = {}): Surroundings {
  return {
    platform: 'linux',
    home: '/home/me',
    searchPath: '/usr/bin:/opt/antt',
    folder: '/work',
    isExecutable: (file) => files.includes(file),
    ...more,
  };
}

const windows = { platform: 'win32', home: 'C:\\Users\\me', searchPath: 'C:\\bin;D:\\antt', folder: 'C:\\work' } as const;

test('a name is looked up on PATH, in order', () => {
  assert.deepEqual(resolveAntt('antt', around(['/opt/antt/antt'])), { kind: 'found', file: '/opt/antt/antt' });
  assert.deepEqual(resolveAntt('  ', around(['/usr/bin/antt', '/opt/antt/antt'])), {
    kind: 'found',
    file: '/usr/bin/antt',
  });
});

test('a missing name says where it was looked for', () => {
  assert.deepEqual(resolveAntt('antt', around([])), { kind: 'missing', reason: '`antt` is not on PATH' });
});

test('empty and relative PATH entries are skipped, since the working folder may be hostile', () => {
  const it = around(['antt', './antt', '/work/antt'], { searchPath: ':.:bin' });
  assert.equal(resolveAntt('antt', it).kind, 'missing');
});

test('paths: absolute, at home and relative to the folder', () => {
  const files = ['/x/antt', '/home/me/bin/antt', '/work/target/release/antt'];
  assert.deepEqual(resolveAntt('/x/antt', around(files)), { kind: 'found', file: '/x/antt' });
  assert.deepEqual(resolveAntt('~/bin/antt', around(files)), { kind: 'found', file: '/home/me/bin/antt' });
  assert.deepEqual(resolveAntt('target/release/antt', around(files)), {
    kind: 'found',
    file: '/work/target/release/antt',
  });
  const none = resolveAntt('target/antt', around(files, { folder: undefined }));
  assert.equal(none.kind, 'missing');
});

test('on Windows .exe may be left out, and scripts are refused', () => {
  const it = around(['D:\\antt\\antt.exe', 'C:\\x\\antt.cmd'], windows);
  assert.deepEqual(resolveAntt('antt', it), { kind: 'found', file: 'D:\\antt\\antt.exe' });
  assert.deepEqual(resolveAntt('D:\\antt\\antt.exe', it), { kind: 'found', file: 'D:\\antt\\antt.exe' });
  assert.equal(resolveAntt('C:\\x\\antt.cmd', it).kind, 'missing');
});

test('a folder is no executable file', () => {
  assert.equal(isExecutableFile(process.cwd()), false);
  assert.equal(isExecutableFile(process.execPath), true);
});
