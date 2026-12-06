import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { r3ModelDescriptor, type ModelAdapter } from '@codryn/core';
import { createR2Project, gitFixtureEnvironment } from '@codryn/test-support';
import { expect, it } from 'vitest';
import { createR3Infrastructure } from '../src/create-r3-infrastructure.js';
import { gitExecutable } from '../src/git/local-git-command.js';
import { createDesktopRuntimeFactory } from '../src/model/r3-runtime-factory.js';

const execFileAsync = promisify(execFile);

it('denies a Git branch proposal before allowing a separately approved call', async () => {
  const fixture = await createR2Project('git');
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
    const approvedCall = randomUUID();
    const command = { executable, args: ['branch', branch], cwd: root, timeoutMs: 10_000, maxOutputBytes: 4096 };
    const model: ModelAdapter = {
      descriptor: r3ModelDescriptor('demo'),
      async *stream(request) {
        const previous = request.previousToolResults.at(-1);
        if (previous?.callId === approvedCall) {
          yield { type: 'text_delta', text: 'Návrhy na vytvoření větve byly vyřízeny.' };
        } else {
          yield { type: 'tool_call', call: {
            callId: previous?.callId === deniedCall ? approvedCall : deniedCall,
            toolId: 'command.run', toolVersion: 1,
            arguments: { command, reason: 'Vytvořit testovací větev.', impact: 'Přidá lokální větev bez přepnutí.' }
          } };
        }
        yield { type: 'completed' };
      }
    };
    const desktop = await createR3Infrastructure({
      userDataPath: fixture.userData,
      runtimeFactory: resources => createDesktopRuntimeFactory({
        ...resources, userDataPath: fixture.userData, nodeExecutable: process.execPath,
        providerFactory: async () => ({ model, dispose() {} })
      })
    });
    host = desktop;
    const project = await desktop.projects.open(root, AbortSignal.timeout(10_000));
    const chat = await desktop.chats.create(project.id, 'Samostatné schválení příkazu Git');
    const job = await desktop.manager.submit({
      requestId: randomUUID(), chatId: chat.id, mode: 'demo', maxSteps: 4, task: 'Navrhni vytvoření testovací větve.'
    });
    async function pending(callId: string) {
      const read = async () => (await desktop.resources.projections.snapshot(chat.id)).permissions.find(item => item.callId === callId);
      await expect.poll(read, { timeout: 12_000 }).toMatchObject({ command, state: 'pending' });
      const permission = await read();
      if (!permission) throw new Error('Pending Git command disappeared.');
      return permission;
    }

    const first = await pending(deniedCall);
    await expect(git('show-ref', '--verify', '--quiet', branchRef)).rejects.toMatchObject({ code: 1 });
    expect(await desktop.answerPermission(chat.id, project.id, {
      id: first.id, digest: first.digest, decision: 'deny'
    })).toBe('accepted');

    const second = await pending(approvedCall);
    expect(second.digest).not.toBe(first.digest);
    await expect(git('show-ref', '--verify', '--quiet', branchRef)).rejects.toMatchObject({ code: 1 });
    expect(await git('rev-parse', 'HEAD')).toBe(head);
    expect(await readFile(indexPath)).toEqual(index);
    const db = desktop.resources.database;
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
    expect(processOwner.get(approvedCall)).toEqual({ stopped: 1 });
    expect(processResult.get(approvedCall)).toBeDefined();
    const { commands } = await desktop.resources.projections.snapshot(chat.id);
    expect(commands.find(item => item.callId === approvedCall)).toMatchObject({
      status: 'succeeded', exitCode: 0, treeStopped: true
    });
    expect(await git('rev-parse', '--verify', branchRef)).toBe(head);
    expect(await git('rev-parse', 'HEAD')).toBe(head);
    expect(await git('symbolic-ref', 'HEAD')).toBe('refs/heads/main');
    expect(await readFile(indexPath)).toEqual(index);
  } finally {
    try {
      if (host) {
        await host.shutdown(AbortSignal.timeout(10_000));
        host.close();
      }
    } finally {
      await fixture.close();
    }
  }
}, 60_000);
