import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, realpath, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { r3ModelDescriptor, type ModelAdapter } from '@codryn/core';
import { createR2Project, gitFixtureEnvironment } from '@codryn/test-support';
import { expect, it } from 'vitest';
import { createR3Infrastructure } from '../src/create-r3-infrastructure.js';
import { GitResourceCoordinator, resolveGitResource } from '../src/git/git-resource-coordinator.js';
import { gitExecutable } from '../src/git/local-git-command.js';
import { verifiedGitExecutable } from '../src/git/windows-git-mutation-executor.js';
import { R2CommandRunner } from '../src/process/r2-command-runner.js';
import { createDesktopRuntimeFactory } from '../src/model/r3-runtime-factory.js';

const execFileAsync = promisify(execFile);

it('uses one protected Git audit for each approved branch proposal and blocks the generic runner', async () => {
  const fixture = await createR2Project('git');
  const profile = await mkdtemp(join(tmpdir(), 'codryn-branch-permission-'));
  let runtimeStarted = false;
  let host: Awaited<ReturnType<typeof createR3Infrastructure>> | undefined;
  try {
    const root = await realpath(fixture.root);
    const executable = await gitExecutable();
    const branch = 'consent-proof';
    const branchRef = `refs/heads/${branch}`;
    const git = async (...args: string[]) => (await execFileAsync(executable, args, {
      cwd: root, env: gitFixtureEnvironment(), windowsHide: true, timeout: 5000
    })).stdout.trim();
    const indexPath = join(root, '.git', 'index');
    const head = await git('rev-parse', 'HEAD');
    const index = await readFile(indexPath);
    const deniedCall = randomUUID();
    const busyCall = randomUUID();
    const staleCall = randomUUID();
    const approvedCall = randomUUID();
    const bypassCall = randomUUID();
    const calls = [deniedCall, busyCall, staleCall, approvedCall, bypassCall];
    const command = { executable, args: ['branch', branch], cwd: root, timeoutMs: 60_000, maxOutputBytes: 4096 };
    const generic = new R2CommandRunner(root);
    await expect(generic.run(command, AbortSignal.timeout(10000))).resolves.toMatchObject({
      status: 'failed', exitCode: null
    });
    await expect(git('show-ref', '--verify', '--quiet', branchRef)).rejects.toMatchObject({ code: 1 });
    const model: ModelAdapter = {
      descriptor: r3ModelDescriptor('demo'),
      async *stream(request) {
        const previous = request.previousToolResults.at(-1);
        const index = previous ? calls.findIndex(callId => callId === previous.callId) + 1 : 0;
        const callId = calls[index];
        if (!callId) {
          yield { type: 'text_delta', text: 'Návrhy na vytvoření větve byly vyřízeny.' };
        } else {
          yield { type: 'tool_call', call: {
            callId,
            toolId: 'command.run', toolVersion: 1,
            arguments: { command: callId === bypassCall
              ? { ...command, args: ['update-ref', 'refs/heads/escaped', head] } : command, reason: 'Vytvořit testovací větev.', impact: 'Přidá lokální větev bez přepnutí.' }
          } };
        }
        yield { type: 'completed' };
      }
    };
    const desktop = await createR3Infrastructure({
      userDataPath: profile,
      runtimeFactory: resources => {
        const createRuntime = createDesktopRuntimeFactory({
          ...resources, userDataPath: profile, nodeExecutable: process.execPath,
          providerFactory: async () => ({ model, dispose() {} })
        });
        return input => {
          runtimeStarted = true;
          return createRuntime(input);
        };
      }
    });
    host = desktop;
    const project = await desktop.projects.open(root, AbortSignal.timeout(10_000));
    await expect(verifiedGitExecutable(executable)).resolves.toMatch(/[/\\]git\.exe$/iu);
    expect(await desktop.localGit.status(project.id, AbortSignal.timeout(10000))).toMatchObject({
      mode: 'git', snapshotId: expect.any(String), head, reason: null, limited: false, projectPrefix: ''
    });
    const chat = await desktop.chats.create(project.id, 'Samostatné schválení příkazu Git');
    const job = await desktop.manager.submit({
      requestId: randomUUID(), chatId: chat.id, mode: 'demo', maxSteps: 7, task: 'Navrhni vytvoření testovací větve.'
    });
    async function pending(callId: string) {
      const read = async () => (await desktop.resources.projections.snapshot(chat.id)).permissions.find(item => item.callId === callId);
      await expect.poll(read, { timeout: runtimeStarted ? 30_000 : 60_000 }).toMatchObject({ command, state: 'pending' }).catch(error => {
        const tool = desktop.resources.database.prepare('SELECT state, error_code FROM tool_calls WHERE call_id=?').get(callId);
        const run = desktop.resources.database.prepare("SELECT state, json_extract(failure_json, '$.code') AS failure FROM desktop_jobs WHERE id=?").get(job.jobId);
        throw new Error(JSON.stringify({ runtimeStarted, tool, run }), { cause: error });
      });
      const permission = await read();
      if (!permission) throw new Error('Pending Git command disappeared.');
      return permission;
    }

    const first = await pending(deniedCall);
    await expect(git('show-ref', '--verify', '--quiet', branchRef)).rejects.toMatchObject({ code: 1 });
    expect(await desktop.answerPermission(chat.id, project.id, {
      id: first.id, digest: first.digest, decision: 'deny'
    })).toBe('accepted');

    const db = desktop.resources.database;
    const events = (callId: string) => db.prepare(`SELECT json_extract(payload_json, '$.status') AS status
      FROM events WHERE event_type='git.operation' AND correlation_id=? ORDER BY sequence`).all(callId);

    const gitDir = join(root, '.git');
    const gitDirInfo = await stat(gitDir, { bigint: true });
    const resource = await resolveGitResource(gitDir);
    const otherProfile = new GitResourceCoordinator({ profileId: 'branch-permission-competing-profile' });
    const competing = await pending(busyCall);
    await otherProfile.withExclusive(resource, randomUUID(), AbortSignal.timeout(75000), async lease => {
      try {
        expect(await desktop.answerPermission(chat.id, project.id, {
          id: competing.id, digest: competing.digest, decision: 'allow_once'
        })).toBe('accepted');
        await expect.poll(() => events(busyCall), { timeout: 60_000 })
          .toEqual([{ status: 'queued' }, { status: 'rejected' }]);
        await expect(git('show-ref', '--verify', '--quiet', branchRef)).rejects.toMatchObject({ code: 1 });
      } finally { await lease.recordNotStarted(); }
    }, { kind: 'ref-only', worktreeId: { gitDir, identity: gitDirInfo.dev.toString(16) + ':' + gitDirInfo.ino.toString(16) } });

    const stale = await pending(staleCall);
    await git('update-ref', 'refs/heads/external-change', head);
    expect(await desktop.answerPermission(chat.id, project.id, {
      id: stale.id, digest: stale.digest, decision: 'allow_once'
    })).toBe('accepted');
    await expect.poll(() => events(staleCall), { timeout: 60_000 })
      .toEqual([{ status: 'queued' }, { status: 'rejected' }]);
    await expect(git('show-ref', '--verify', '--quiet', branchRef)).rejects.toMatchObject({ code: 1 });

    const second = await pending(approvedCall);
    expect(second.digest).not.toBe(first.digest);
    await expect(git('show-ref', '--verify', '--quiet', branchRef)).rejects.toMatchObject({ code: 1 });
    expect(await git('rev-parse', 'HEAD')).toBe(head);
    expect(await readFile(indexPath)).toEqual(index);
    const permissionState = db.prepare('SELECT state, claimed FROM permission_requests WHERE call_id = ?');
    const processOwner = db.prepare('SELECT stopped FROM desktop_command_owners WHERE call_id = ?');
    const processResult = db.prepare('SELECT result_json FROM desktop_command_results WHERE call_id = ?');
    expect(permissionState.get(deniedCall)).toEqual({ state: 'denied', claimed: 0 });
    for (const callId of [deniedCall, approvedCall]) {
      expect(processOwner.get(callId)).toBeUndefined();
      expect(processResult.get(callId)).toBeUndefined();
    }
    expect(await desktop.answerPermission(chat.id, project.id, {
      id: second.id, digest: second.digest, decision: 'allow_once'
    })).toBe('accepted');

    await desktop.manager.wait(job.jobId);
    expect(permissionState.get(approvedCall)).toEqual({ state: 'allowed_once', claimed: 1 });
    expect(processOwner.get(deniedCall)).toBeUndefined();
    expect(processResult.get(deniedCall)).toBeUndefined();
    expect(processOwner.get(approvedCall)).toBeUndefined();
    const { commands } = await desktop.resources.projections.snapshot(chat.id);
    expect(commands.find(item => item.callId === approvedCall)).toMatchObject({
      status: 'succeeded', exitCode: 0, treeStopped: true
    });
    expect(events(approvedCall)).toEqual([{ status: 'queued' }, { status: 'started' }, { status: 'applied' }]);
    for (const callId of calls) expect(processOwner.get(callId)).toBeUndefined();
    expect(events(deniedCall)).toEqual([]);
    expect(events(bypassCall)).toEqual([]);
    expect(permissionState.get(bypassCall)).toBeUndefined();
    await expect(git('show-ref', '--verify', '--quiet', 'refs/heads/escaped')).rejects.toMatchObject({ code: 1 });
    expect(await git('rev-parse', '--verify', branchRef)).toBe(head);
    expect(await git('rev-parse', 'HEAD')).toBe(head);
    expect(await git('symbolic-ref', 'HEAD')).toBe('refs/heads/main');
    expect(await readFile(indexPath)).toEqual(index);
  } finally {
    try {
      if (host) {
        await host.shutdown(AbortSignal.timeout(35_000));
        host.close();
      }
    } finally {
      await Promise.all([fixture.close(), rm(profile, { recursive: true, force: true })]);
    }
  }
}, 210_000);
