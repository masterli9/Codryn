import { access, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceObservation } from '@codryn/core';
import { createR2Infrastructure } from '../src/create-r2-infrastructure.js';
import { FileWorkspaceObserver } from '../src/filesystem/workspace-observer.js';
import { ProjectGitState } from '../src/git/project-git-state.js';
import * as persistence from '../src/persistence/open-database.js';

const scenario = { id: 'initialization-only', steps: [] };
const observation: WorkspaceObservation = { fingerprint: 'initial', gitIdentity: null, complete: true };

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'codryn-r2-init-cancel-'));
  const projectRoot = join(directory, 'project');
  const userDataPath = join(directory, 'profile');
  await mkdir(projectRoot);
  return { projectRoot, userDataPath, scenario, close: () => rm(directory, { recursive: true, force: true }) };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

afterEach(() => vi.restoreAllMocks());

describe('R2 initialization cancellation', () => {
  it('rejects an expired request before creating profile storage or starting observation/Git work', async () => {
    const input = await fixture();
    const reason = new Error('request deadline');
    const inspect = vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockResolvedValue(observation);
    const git = vi.spyOn(ProjectGitState.prototype, 'inspect').mockResolvedValue({ mode: 'non-git', reason: 'not_repository' });
    try {
      await expect(createR2Infrastructure({ ...input, initializationSignal: AbortSignal.abort(reason) })).rejects.toBe(reason);
      await expect(access(input.userDataPath)).rejects.toMatchObject({ code: 'ENOENT' });
      expect(inspect).not.toHaveBeenCalled();
      expect(git).not.toHaveBeenCalled();
    } finally { await input.close(); }
  });

  it.each(['original-reason', 'normalized-observer-error'])('passes the original signal, drains cancelled startup, and closes owned resources (%s)', async failure => {
    const input = await fixture();
    const controller = new AbortController();
    const reason = new Error('request deadline');
    const started = deferred(), drain = deferred();
    let ownedDatabase: DatabaseSync | undefined;
    const open = persistence.openR0Database;
    vi.spyOn(persistence, 'openR0Database').mockImplementation(path => { ownedDatabase = open(path); return ownedDatabase; });
    const close = vi.spyOn(FileWorkspaceObserver.prototype, 'close');
    vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockImplementation(async signal => {
      expect(signal).toBe(controller.signal);
      started.resolve();
      await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }));
      await drain.promise;
      if (failure === 'normalized-observer-error') throw new Error('R2_WORKSPACE_CANCELLED');
      signal.throwIfAborted();
      return observation;
    });
    const creation = createR2Infrastructure({ ...input, initializationSignal: controller.signal });
    const rejected = expect(creation).rejects.toBe(reason);
    let settled = false;
    void creation.then(() => { settled = true; }, () => { settled = true; });
    try {
      await started.promise;
      controller.abort(reason);
      await Promise.resolve();
      expect(settled).toBe(false);
      expect(close).not.toHaveBeenCalled();
      drain.resolve();
      await rejected;
      expect(close).toHaveBeenCalledTimes(1);
      expect(ownedDatabase).toBeDefined();
      expect(() => ownedDatabase?.prepare('SELECT 1')).toThrow();
    } finally {
      controller.abort(reason); drain.resolve();
      await creation.catch(() => undefined);
      await input.close();
    }
  });

  it('does not publish an initial snapshot when an observer returns after the request expired', async () => {
    const input = await fixture();
    const controller = new AbortController();
    const reason = new Error('expired during startup');
    const observe = vi.fn();
    try {
      await expect(createR2Infrastructure({ ...input, initializationSignal: controller.signal,
        workspaceStore: { current: vi.fn(), observe },
        workspaceObserver: { inspect: async signal => { expect(signal).toBe(controller.signal); controller.abort(reason); return observation; } }
      })).rejects.toBe(reason);
      expect(observe).not.toHaveBeenCalled();
    } finally { await input.close(); }
  });

  it('keeps default startup compatible and leaves an injected observer and shared database owned by their caller', async () => {
    const input = await fixture();
    vi.spyOn(FileWorkspaceObserver.prototype, 'inspect').mockResolvedValue(observation);
    const initial = await createR2Infrastructure(input);
    initial.close();
    const database = persistence.openR0Database(join(input.userDataPath, 'codryn.sqlite'));
    const close = vi.fn();
    const observer = { inspect: vi.fn(async () => observation), close };
    const reason = new Error('shared request expired');
    const controller = new AbortController();
    observer.inspect.mockImplementation(async () => { controller.abort(reason); return observation; });
    try {
      await expect(createR2Infrastructure({ ...input, database, workspaceObserver: observer, initializationSignal: controller.signal })).rejects.toBe(reason);
      expect(close).not.toHaveBeenCalled();
      expect(database.prepare('SELECT 1 AS alive').get()?.alive).toBe(1);
    } finally { database.close(); await input.close(); }
  });
});