import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceObservation } from '@codryn/core';
import { createR3Infrastructure } from '../src/create-r3-infrastructure.js';
import { FileWorkspaceObserver } from '../src/filesystem/workspace-observer.js';
import { ProjectGitState } from '../src/git/project-git-state.js';

const observation: WorkspaceObservation = { fingerprint: 'initial', gitIdentity: null, complete: true };
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'codryn-r3-scan-cancel-'));
  const root = join(directory, 'project');
  await mkdir(root);
  vi.spyOn(ProjectGitState.prototype, 'inspect').mockResolvedValue({ mode: 'non-git', reason: 'not_repository' });
  const host = await createR3Infrastructure({ userDataPath: join(directory, 'profile'), runtimeFactory: () => async () => { throw new Error('unused'); } });
  const project = await host.projects.open(root, new AbortController().signal);
  const observer = await host.resources.observer(project.id);
  return { host, observer, close: async () => { await host.shutdown(AbortSignal.timeout(2000)); host.close(); await rm(directory, { recursive: true, force: true }); } };
}
afterEach(() => vi.restoreAllMocks());

describe('R3 shared observer cancellation', () => {
  it('lets an existing scan waiter abort promptly while the creator continues and completes', async () => {
    const started = deferred(), release = deferred();
    let scanSignal: AbortSignal | undefined;
    const inspect = vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockImplementation(async signal => {
      scanSignal = signal; started.resolve(); await release.promise; return observation;
    });
    const input = await fixture();
    const creator = new AbortController(), waiter = new AbortController();
    const reason = new Error('joining request deadline');
    const created = input.observer.inspect(creator.signal);
    try {
      await started.promise;
      const remove = vi.spyOn(waiter.signal, 'removeEventListener');
      const joined = input.observer.inspect(waiter.signal);
      const rejected = expect(joined).rejects.toBe(reason);
      waiter.abort(reason);
      await rejected;
      expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
      expect(scanSignal?.aborted).toBe(false);
      expect(inspect).toHaveBeenCalledTimes(1);
      release.resolve();
      await expect(created).resolves.toEqual(observation);
    } finally { release.resolve(); await created.catch(() => undefined); await input.close(); }
  });

  it.each(['original-reason', 'normalized-observer-error'])('restores the creator reason after owned scan drain and allows another scan (%s)', async failure => {
    const started = deferred(), drain = deferred();
    let cleaned = 0;
    let scanSignal: AbortSignal | undefined;
    const inspect = vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockImplementationOnce(async signal => {
      scanSignal = signal; started.resolve();
      try {
        await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }));
        await drain.promise;
        if (failure === 'normalized-observer-error') throw new Error('R2_WORKSPACE_CANCELLED');
        signal.throwIfAborted();
        return observation;
      } finally { cleaned += 1; }
    }).mockResolvedValue(observation);
    const input = await fixture();
    const controller = new AbortController(), reason = new Error('owning request deadline');
    const created = input.observer.inspect(controller.signal);
    const rejected = expect(created).rejects.toBe(reason);
    let settled = false;
    void created.then(() => { settled = true; }, () => { settled = true; });
    try {
      await started.promise;
      controller.abort(reason);
      expect(scanSignal?.reason).toBe(reason);
      await Promise.resolve();
      expect(settled).toBe(false);
      expect(cleaned).toBe(0);
      drain.resolve(); await rejected;
      expect(cleaned).toBe(1);
      await expect(input.observer.inspect(new AbortController().signal)).resolves.toEqual(observation);
      expect(inspect).toHaveBeenCalledTimes(2);
    } finally { controller.abort(reason); drain.resolve(); await created.catch(() => undefined); await input.close(); }
  });
});