import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceObservation } from '@codryn/core';
import { createR3Infrastructure } from '../src/create-r3-infrastructure.js';
import { FileWorkspaceObserver } from '../src/filesystem/workspace-observer.js';
import { workspaceAccess } from '../src/filesystem/workspace-access.js';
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
  const close = async () => {
    const result = await host.shutdown(AbortSignal.timeout(2000));
    host.close();
    await rm(directory, { recursive: true, force: true });
    expect(result.stopped).toBe(true);
  };
  return { host, observer, root, close };
}
afterEach(() => vi.restoreAllMocks());

describe('R3 shared observer cancellation', () => {
  it('keeps the active model observation alive when its initial caller cancels', async () => {
    const input = await fixture();
    const started = deferred(), release = deferred();
    const inspect = vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockImplementation(async signal => {
      started.resolve();
      await release.promise;
      if (signal.aborted) throw new Error('R2_GIT_CANCELLED');
      return observation;
    });
    const creator = new AbortController(), model = new AbortController();
    const reason = new Error('snapshot deadline');
    const first = input.observer.inspect(creator.signal);
    const rejected = expect(first).rejects.toBe(reason);
    try {
      await started.promise;
      const joined = input.observer.inspect(model.signal);
      creator.abort(reason);
      release.resolve();
      await rejected;
      await expect(joined).resolves.toEqual(observation);
      expect(inspect).toHaveBeenCalledTimes(1);
    } finally { release.resolve(); await input.close(); }
  });

  it('drains the last subscriber before a writer and rejects new joins during cancellation', async () => {
    const input = await fixture();
    const started = deferred(), drain = deferred();
    const inspect = vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockImplementationOnce(async signal => {
      started.resolve();
      await drain.promise;
      signal.throwIfAborted();
      return observation;
    }).mockResolvedValue(observation);
    const creator = new AbortController(), model = new AbortController();
    const first = input.observer.inspect(creator.signal);
    const snapshotReason = new Error('snapshot stopped');
    const rejected = expect(first).rejects.toBe(snapshotReason);
    try {
      await started.promise;
      const joined = input.observer.inspect(model.signal);
      const reason = new Error('model stopped');
      let settled = false;
      const cancelled = expect(joined).rejects.toBe(reason).then(() => { settled = true; });
      let written = false;
      const writer = workspaceAccess.mutate(input.root, new AbortController().signal, async () => { written = true; });
      creator.abort(snapshotReason);
      expect(inspect.mock.calls[0]?.[0].aborted).toBe(false);
      model.abort(reason);
      expect(inspect.mock.calls[0]?.[0].reason).toBe(reason);
      await expect(input.observer.inspect(new AbortController().signal)).rejects.toThrow('R3_PROJECT_BUSY');
      expect(settled).toBe(false);
      expect(written).toBe(false);
      expect(inspect).toHaveBeenCalledTimes(1);
      drain.resolve();
      await Promise.all([cancelled, rejected, writer]);
      await expect(input.observer.inspect(new AbortController().signal)).resolves.toEqual(observation);
    } finally { drain.resolve(); await input.close(); }
  });

  it('removes a timed-out queued observation without starting the scanner', async () => {
    const input = await fixture();
    const entered = deferred(), release = deferred(), queue = new AbortController();
    const writer = workspaceAccess.mutate(input.root, new AbortController().signal, async () => {
      entered.resolve();
      await release.promise;
    });
    const inspect = vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockResolvedValue(observation);
    try {
      await entered.promise;
      const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(queue.signal);
      const background = input.observer.inspect(new AbortController().signal);
      const expected = expect(background).rejects.toMatchObject({ name: 'TimeoutError', message: 'R3_WORKSPACE_QUEUE_TIMEOUT' });
      expect(timeout.mock.calls).toEqual([[5000]]);
      queue.abort();
      await expected;
      release.resolve();
      await writer;
      expect(inspect).not.toHaveBeenCalled();
      await expect(input.observer.inspect(new AbortController().signal)).resolves.toEqual(observation);
      expect(inspect).toHaveBeenCalledTimes(1);
    } finally { release.resolve(); await writer; await input.close(); }
  });

  it('allows the model to share a scan after the writer releases the lock and the queue deadline expires', async () => {
    const input = await fixture();
    const entered = deferred(), release = deferred(), started = deferred(), finish = deferred();
    const queue = new AbortController(), execution = new AbortController();
    const writer = workspaceAccess.mutate(input.root, new AbortController().signal, async () => {
      entered.resolve();
      await release.promise;
    });
    const inspect = vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockImplementation(async signal => {
      started.resolve();
      await finish.promise;
      if (signal.aborted) throw new Error('R2_GIT_CANCELLED');
      return observation;
    });
    try {
      await entered.promise;
      const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(queue.signal).mockReturnValueOnce(execution.signal);
      const background = input.observer.inspect(new AbortController().signal);
      expect(inspect).not.toHaveBeenCalled();
      release.resolve();
      await started.promise;
      const model = input.observer.inspect(new AbortController().signal);
      queue.abort();
      const late = input.observer.inspect(new AbortController().signal);
      finish.resolve();
      const results = await Promise.allSettled([background, model, late]);
      expect(results).toEqual(Array(3).fill({ status: 'fulfilled', value: observation }));
      expect(timeout.mock.calls).toEqual([[5000], [5000]]);
      expect(inspect).toHaveBeenCalledTimes(1);
    } finally { release.resolve(); finish.resolve(); await writer; await input.close(); }
  });

  it.each(['late result', 'Git cancellation'])('reports the execution deadline as TimeoutError after %s', async outcome => {
    const input = await fixture();
    const deadline = new AbortController(), started = deferred(), release = deferred();
    const timeout = vi.spyOn(AbortSignal, 'timeout')
      .mockReturnValueOnce(new AbortController().signal).mockReturnValueOnce(deadline.signal);
    vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockImplementation(async signal => {
      started.resolve();
      await release.promise;
      if (outcome === 'Git cancellation' && signal.aborted) throw new Error('R2_GIT_CANCELLED');
      return observation;
    });
    const first = input.observer.inspect(new AbortController().signal);
    try {
      await started.promise;
      const joined = input.observer.inspect(new AbortController().signal);
      expect(timeout.mock.calls).toEqual([[5000], [5000]]);
      deadline.abort(new Error('fixture-secret'));
      await expect(input.observer.inspect(new AbortController().signal)).rejects.toThrow('R3_PROJECT_BUSY');
      release.resolve();
      const expected = { name: 'TimeoutError', message: 'R3_WORKSPACE_SCAN_TIMEOUT' };
      await Promise.all([expect(first).rejects.toMatchObject(expected), expect(joined).rejects.toMatchObject(expected)]);
    } finally { release.resolve(); await input.close(); }
  });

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

  it.each(['original-reason', 'normalized-observer-error', 'deadline-during-drain'])('restores the creator reason after owned scan drain and allows another scan (%s)', async failure => {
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
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, 'timeout')
      .mockReturnValueOnce(new AbortController().signal).mockReturnValueOnce(deadline.signal);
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
      if (failure === 'deadline-during-drain') deadline.abort();
      drain.resolve(); await rejected;
      expect(cleaned).toBe(1);
      await expect(input.observer.inspect(new AbortController().signal)).resolves.toEqual(observation);
      expect(inspect).toHaveBeenCalledTimes(2);
    } finally { controller.abort(reason); drain.resolve(); await created.catch(() => undefined); await input.close(); }
  });
});
