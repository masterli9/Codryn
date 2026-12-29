import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { expect, it, vi } from 'vitest';
import { createR3Infrastructure } from '../src/create-r3-infrastructure.js';
import { ProjectGitState } from '../src/git/project-git-state.js';
import { workspaceAccess } from '../src/filesystem/workspace-access.js';

vi.mock('node:fs/promises', async importOriginal => {
  const actual = await importOriginal<typeof fs>();
  return { ...actual, realpath: vi.fn(actual.realpath), stat: vi.fn(actual.stat) };
});

const baseline = { mode: 'non-git', reason: 'not_repository' } as const;
const observeWorkspace = workspaceAccess.observe.bind(workspaceAccess);
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
async function fixture() {
  const directory = await fs.mkdtemp(join(tmpdir(), 'codryn-r3-project-inspection-'));
  const root = join(directory, 'project');
  await fs.mkdir(root);
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const inspect = vi.spyOn(ProjectGitState.prototype, 'inspect').mockResolvedValue(baseline);
  const host = await createR3Infrastructure({ userDataPath: join(directory, 'profile'), runtimeFactory: () => async () => { throw new Error('unused'); } });
  const project = await host.projects.open(root, new AbortController().signal);
  // Only metadata calls used by get(): deterministic microtasks instead of disk timing.
  const details = await fs.stat(root);
  vi.mocked(fs.realpath).mockResolvedValue(root);
  vi.mocked(fs.stat).mockResolvedValue(details);
  inspect.mockClear();
  const admissions = vi.spyOn(workspaceAccess, 'observe');
  const close = async () => {
    vi.mocked(fs.realpath).mockReset(); vi.mocked(fs.stat).mockReset();
    vi.restoreAllMocks();
    const result = await host.shutdown(AbortSignal.timeout(2000));
    host.close(); vi.useRealTimers();
    await fs.rm(directory, { recursive: true, force: true });
    expect(result.stopped).toBe(true);
  };
  return { host, project, root, inspect, admissions, close };
}

it.each(['initial', 'joining'] as const)('shares overlapping Git inspection and isolates %s caller cancellation', async cancelled => {
  const input = await fixture(), started = deferred(), release = deferred();
  let inspectionSignal: AbortSignal | undefined;
  input.inspect.mockImplementation(async signal => {
    inspectionSignal = signal; started.resolve(); await release.promise; signal.throwIfAborted(); return baseline;
  });
  const first = new AbortController(), second = new AbortController(), reason = new Error('caller cancelled');
  const a = input.host.projects.get(input.project.id, first.signal).then(value => ({ value }), error => ({ error }));
  let b: Promise<unknown> | undefined;
  try {
    await started.promise;
    const joined = input.host.projects.get(input.project.id, second.signal).then(value => ({ value }), error => ({ error }));
    b = joined;
    await setImmediate();
    expect(input.admissions).toHaveBeenCalledTimes(1);
    expect(input.inspect).toHaveBeenCalledTimes(1);
    (cancelled === 'initial' ? first : second).abort(reason);
    const cancelledResult = cancelled === 'initial' ? a : joined;
    expect(await Promise.race([cancelledResult, setImmediate().then(() => 'pending')])).toEqual({ error: reason });
    expect(inspectionSignal?.aborted).toBe(false);
    release.resolve();
    expect(await (cancelled === 'initial' ? joined : a)).toMatchObject({ value: { available: true } });
    input.inspect.mockResolvedValue(baseline);
    await input.host.projects.get(input.project.id);
    expect(input.inspect).toHaveBeenCalledTimes(2); // completed results are never cached
  } finally { release.resolve(); await Promise.all([a, b]); await input.close(); }
});

it('removes a final cancelled project inspection from the workspace queue before the writer releases', async () => {
  const input = await fixture(), entered = deferred(), release = deferred(), queued = deferred();
  const writer = workspaceAccess.mutate(input.root, new AbortController().signal, async () => { entered.resolve(); await release.promise; });
  input.admissions.mockImplementation((root, signal, action) => { queued.resolve(); return observeWorkspace(root, signal, action); });
  const caller = new AbortController(), reason = new Error('project request cancelled');
  let pending: Promise<unknown> | undefined;
  try {
    await entered.promise;
    pending = input.host.projects.get(input.project.id, caller.signal).then(value => ({ value }), error => ({ error }));
    await queued.promise; caller.abort(reason);
    expect(await Promise.race([pending, setImmediate().then(() => 'pending')])).toEqual({ error: reason });
    expect(input.inspect).not.toHaveBeenCalled();
    release.resolve(); await writer;
    expect(await input.host.projects.get(input.project.id)).toMatchObject({ available: true });
    expect(input.inspect).toHaveBeenCalledTimes(1);
  } finally { release.resolve(); await writer; await pending; await input.close(); }
});
