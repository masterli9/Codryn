import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers';
import { spawn } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { expect, it, vi } from 'vitest';
import { WindowsGuardedWriter } from '../src/filesystem/windows-guarded-writer.js';

vi.mock('node:child_process', async importOriginal => {
  const actual = await importOriginal<{ spawn: typeof spawn }>();
  return { ...actual, spawn: vi.fn() };
});

it.each([true, false])('drains worker stdout after exit before classifying a failed open (structured response: %s)', async response => {
  const root = await mkdtemp(join(tmpdir(), 'codryn-guard-protocol-'));
  await writeFile(join(root, 'PriceCard.tsx'), 'fixture');
  const child = new EventEmitter() as EventEmitter & {
    stdout: PassThrough; stderr: PassThrough; stdin: Writable; kill: () => boolean;
  };
  child.stdout = new PassThrough(); child.stderr = new PassThrough();
  child.kill = () => { throw new Error('Already exited worker must only be drained'); };
  child.stdin = new Writable({ write(_chunk, _encoding, done) {
    done();
    queueMicrotask(() => {
      child.emit('exit', 1, null);
      setImmediate(() => {
        if (response) child.stdout.write('{"type":"error","code":"R2_GUARD_BROKEN"}\n');
        child.stdout.end(); child.stderr.end(); child.emit('close', 1, null);
      });
    });
  } });
  vi.mocked(spawn).mockReturnValue(child as unknown as ChildProcessWithoutNullStreams);
  try {
    const writer = new WindowsGuardedWriter(root);
    await expect(writer.open('PriceCard.tsx', createHash('sha256').update('fixture').digest('hex'), new AbortController().signal))
      .rejects.toThrow(response ? 'R2_GUARD_BROKEN' : 'R2_GUARD_WORKER_EXITED');
  } finally { vi.mocked(spawn).mockReset(); await rm(root, { recursive: true, force: true }); }
});
