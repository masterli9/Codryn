import type * as ChildProcessModule from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, expect, it, vi } from 'vitest';

const controls = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock('node:child_process', async importOriginal => ({
  ...await importOriginal<typeof ChildProcessModule>(), spawn: controls.spawn
}));

import { getCurrentProcessIdentity, inspectProcess } from '../src/git/windows-git-mutation-executor.js';

afterEach(() => { vi.useRealTimers(); controls.spawn.mockReset(); });

it.skipIf(process.platform !== 'win32')('returns unknown when the identity helper never exits', async () => {
  vi.useFakeTimers();
  const child = new EventEmitter() as EventEmitter & { stdout: PassThrough; kill: () => boolean };
  child.stdout = new PassThrough();
  child.kill = vi.fn(() => { child.emit('close', null); return true; });
  controls.spawn.mockReturnValue(child);
  let observation = 'pending';
  void inspectProcess({ pid: 12345, creationFileTime: '12345678901234567' }).then(value => { observation = value; });
  await vi.advanceTimersByTimeAsync(11_000);
  expect(observation).toBe('unknown');
  expect(child.kill).toHaveBeenCalledOnce();
}, 15_000);

it.skipIf(process.platform !== 'win32')('reuses the verified identity of the current process', async () => {
  controls.spawn.mockImplementation(() => {
    const child = new EventEmitter() as EventEmitter & { stdout: PassThrough };
    child.stdout = new PassThrough();
    queueMicrotask(() => {
      child.stdout.write(JSON.stringify({ type: 'inspection', creationFileTime: '12345678901234567' }) + '\n');
      child.emit('close', 0);
    });
    return child;
  });
  const [first, second] = await Promise.all([getCurrentProcessIdentity(), getCurrentProcessIdentity()]);
  expect(first).toEqual({ pid: process.pid, creationFileTime: '12345678901234567' });
  expect(second).toEqual(first);
  expect(controls.spawn).toHaveBeenCalledOnce();
});
