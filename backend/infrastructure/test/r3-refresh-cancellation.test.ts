import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { expect, it, vi } from 'vitest';
import { createR3Infrastructure } from '../src/create-r3-infrastructure.js';
import { FileWorkspaceObserver } from '../src/filesystem/workspace-observer.js';
import { ProjectGitState } from '../src/git/project-git-state.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

it.each(['initial', 'joining'] as const)('isolates cancellation of the %s refresh caller', async caller => {
  const directory = await mkdtemp(join(tmpdir(), 'codryn-r3-refresh-cancel-'));
  const root = join(directory, 'project');
  await mkdir(root);
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  vi.spyOn(ProjectGitState.prototype, 'inspect').mockResolvedValue({ mode: 'non-git', reason: 'not_repository' });
  const host = await createR3Infrastructure({
    userDataPath: join(directory, 'profile'),
    runtimeFactory: () => async () => { throw new Error('unused'); }
  });
  const started = deferred(), release = deferred();
  try {
    const project = await host.projects.open(root, new AbortController().signal);
    const chat = await host.chats.create(project.id, 'Obnova');
    let scanSignal: AbortSignal | undefined;
    const inspect = vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockImplementation(async signal => {
      scanSignal = signal;
      started.resolve();
      await release.promise;
      signal.throwIfAborted();
      return { fingerprint: 'initial', gitIdentity: null, complete: true };
    });
    const first = new AbortController(), second = new AbortController();
    const firstResult = host.snapshot(chat.id, first.signal).then(
      value => ({ status: 'fulfilled', value }), reason => ({ status: 'rejected', reason })
    );
    await started.promise;
    const secondResult = host.snapshot(chat.id, second.signal).then(
      value => ({ status: 'fulfilled', value }), reason => ({ status: 'rejected', reason })
    );
    await setImmediate();
    if (caller === 'initial') first.abort(new Error('first snapshot cancelled'));
    else {
      second.abort(new Error('joining snapshot cancelled'));
      const prompt = await Promise.race([secondResult, setImmediate().then(() => ({ status: 'pending' }))]);
      expect(prompt.status).toBe('rejected');
      expect(scanSignal?.aborted).toBe(false);
    }
    release.resolve();
    const [a, b] = await Promise.all([firstResult, secondResult]);
    expect(a.status).toBe(caller === 'initial' ? 'rejected' : 'fulfilled');
    expect(b.status).toBe(caller === 'initial' ? 'fulfilled' : 'rejected');
    expect((caller === 'initial' ? second : first).signal.aborted).toBe(false);
    expect(inspect).toHaveBeenCalledTimes(1);
  } finally {
    release.resolve();
    await host.shutdown(AbortSignal.timeout(2000));
    host.close();
    vi.restoreAllMocks();
    vi.useRealTimers();
    await rm(directory, { recursive: true, force: true });
  }
}, 10000);
