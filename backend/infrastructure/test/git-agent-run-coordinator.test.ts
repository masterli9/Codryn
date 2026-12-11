import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, mkdir, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { expect, it } from 'vitest';
import { GitResourceCoordinator, resolveGitResource } from '../src/git/git-resource-coordinator.js';

const gitCandidates = [
  'C:\\Program Files\\Git\\mingw64\\bin\\git.exe',
  'C:\\Program Files\\Git\\ucrt64\\bin\\git.exe',
  ...(['ProgramFiles', 'ProgramW6432'].flatMap((key) => {
    const root = process.env[key];
    return root ? [join(root, 'WindowsApps', 'OpenAI.CodexPrimaryRuntime.v26-1201-1055-0_26.1201.1055.0_x64__3k8sg7r9htsxt', 'dependencies', 'native', 'git', 'ucrt64', 'bin', 'git.exe')] : [];
  }))
];

async function physicalGitDirIdentity(git: string, worktree: string): Promise<{ gitDir: string; identity: string }> {
  const reported = execFileSync(git, ['-C', worktree, 'rev-parse', '--absolute-git-dir'], { encoding: 'utf8', windowsHide: true }).trim();
  const gitDir = await realpath(reported);
  const details = await stat(gitDir, { bigint: true });
  if (!details.isDirectory() || details.ino <= 0n) throw new Error('test_gitdir_identity_unavailable');
  return { gitDir, identity: `${details.dev.toString(16)}:${details.ino.toString(16)}` };
}

it.skipIf(process.platform !== 'win32')('atomically excludes branch-switch reservations and agent runs by physical gitDir identity', async () => {
  let git: string | undefined;
  for (const candidate of gitCandidates) {
    try { execFileSync(candidate, ['--version'], { stdio: 'ignore', windowsHide: true }); git = candidate; break; }
    catch { /* try the next supported Git installation */ }
  }
  if (!git) throw new Error('test_git_installation_unavailable');

  const temporaryRoot = await mkdtemp(join(tmpdir(), 'codryn-r4-agent-coordination-'));
  const mainWorktree = join(temporaryRoot, 'main');
  const linkedWorktree = join(temporaryRoot, 'linked');
  await mkdir(mainWorktree);
  try {
    execFileSync(git, ['init', '--quiet', mainWorktree], { windowsHide: true });
    execFileSync(git, ['-C', mainWorktree, 'config', 'user.name', 'R4 coordinator test'], { windowsHide: true });
    execFileSync(git, ['-C', mainWorktree, 'config', 'user.email', 'r4-test@example.invalid'], { windowsHide: true });
    execFileSync(git, ['-C', mainWorktree, 'config', 'core.autocrlf', 'false'], { windowsHide: true });
    await writeFile(join(mainWorktree, 'file.txt'), 'stable\n', 'utf8');
    execFileSync(git, ['-C', mainWorktree, 'add', '--', 'file.txt'], { windowsHide: true });
    execFileSync(git, ['-C', mainWorktree, 'commit', '--quiet', '-m', 'fixture'], { windowsHide: true });
    execFileSync(git, ['-C', mainWorktree, 'worktree', 'add', '--quiet', '-b', 'linked-test-branch', linkedWorktree, 'HEAD'], { windowsHide: true });

    const commonDirReported = execFileSync(git, ['-C', mainWorktree, 'rev-parse', '--git-common-dir'], { encoding: 'utf8', windowsHide: true }).trim();
    const commonDir = await realpath(isAbsolute(commonDirReported) ? commonDirReported : join(mainWorktree, commonDirReported));
    const sharedResource = await resolveGitResource(commonDir);
    const mainId = await physicalGitDirIdentity(git, mainWorktree);
    const linkedId = await physicalGitDirIdentity(git, linkedWorktree);
    expect(mainId.identity).not.toBe(linkedId.identity);
    const linkedCommonReported = execFileSync(git, ['-C', linkedWorktree, 'rev-parse', '--git-common-dir'], { encoding: 'utf8', windowsHide: true }).trim();
    expect(await realpath(isAbsolute(linkedCommonReported) ? linkedCommonReported : join(linkedWorktree, linkedCommonReported))).toBe(commonDir);

    const foreignWorktree = join(temporaryRoot, 'foreign');
    await mkdir(foreignWorktree);
    execFileSync(git, ['init', '--quiet', foreignWorktree], { windowsHide: true });
    const foreignId = await physicalGitDirIdentity(git, foreignWorktree);

    const currentIdentity = { pid: process.pid, creationFileTime: '134411200000000001' };
    const coordinatorOptions = (profileId: string) => ({
      profileId,
      getCurrentProcessIdentity: async () => currentIdentity,
      inspectProcess: async () => 'running' as const
    });
    const agentHost = new GitResourceCoordinator(coordinatorOptions('agent-profile'));
    const switchHost = new GitResourceCoordinator(coordinatorOptions('switch-profile'));
    const signal = new AbortController().signal;
    await expect(agentHost.registerAgentRun(sharedResource, foreignId, 'foreign-run', signal)).rejects.toThrow();
    await expect(agentHost.registerAgentRun(sharedResource, { ...mainId, identity: '0:0' }, 'forged-id-run', signal)).rejects.toThrow();
    const gitDirJunction = join(temporaryRoot, 'linked-gitdir-junction');
    await symlink(linkedId.gitDir, gitDirJunction, 'junction');
    await expect(agentHost.registerAgentRun(sharedResource, { ...linkedId, gitDir: gitDirJunction }, 'junction-run', signal)).rejects.toThrow();
    const activeMainRun = await agentHost.registerAgentRun(sharedResource, mainId, 'agent-run-main', signal);

    let defaultMutationStarted = false;
    await expect(switchHost.withExclusive(sharedResource, 'unclassified-mutation', signal, async (lease) => {
      defaultMutationStarted = true;
      await lease.recordNotStarted();
    })).rejects.toThrow('R3_PROJECT_BUSY');
    expect(defaultMutationStarted).toBe(false);

    await expect(agentHost.registerAgentRun(sharedResource, mainId, 'different-run-id-same-worktree', signal)).rejects.toThrow('R3_PROJECT_BUSY');

    let sameWorktreeMutationStarted = false;
    const sameWorktreeSwitch = switchHost.withExclusive(sharedResource, 'switch-main', signal, async (lease) => {
      sameWorktreeMutationStarted = true;
      await lease.recordNotStarted();
    }, { kind: 'branch-switch', worktreeId: mainId });
    await expect(sameWorktreeSwitch).rejects.toThrow('R3_PROJECT_BUSY');
    expect(sameWorktreeMutationStarted).toBe(false);

    let sameWorktreeEditStarted = false;
    await expect(switchHost.withExclusive(sharedResource, 'restore-main', signal, async (lease) => {
      sameWorktreeEditStarted = true;
      await lease.recordNotStarted();
    }, { kind: 'worktree-mutation', worktreeId: mainId })).rejects.toThrow('R3_PROJECT_BUSY');
    expect(sameWorktreeEditStarted).toBe(false);

    for (const kind of ['index-only', 'commit'] as const) {
      await expect(switchHost.withExclusive(sharedResource, `${kind}-main`, signal, async (lease) => {
        await lease.recordNotStarted();
        return kind;
      }, { kind, worktreeId: mainId })).resolves.toBe(kind);
    }

    let differentWorktreeMutationStarted = false;
    await expect(switchHost.withExclusive(sharedResource, 'switch-linked', signal, async (lease) => {
      differentWorktreeMutationStarted = true;
      await lease.recordNotStarted();
      return 'allowed';
    }, { kind: 'branch-switch', worktreeId: linkedId })).resolves.toBe('allowed');
    expect(differentWorktreeMutationStarted).toBe(true);

    let releaseSwitch!: () => void;
    let switchReserved!: () => void;
    const switchGate = new Promise<void>((resolve) => { releaseSwitch = resolve; });
    const reservationReady = new Promise<void>((resolve) => { switchReserved = resolve; });
    const heldSwitch = switchHost.withExclusive(sharedResource, 'switch-before-agent', signal, async (lease) => {
      switchReserved();
      await switchGate;
      await lease.recordNotStarted();
    }, { kind: 'branch-switch', worktreeId: linkedId });
    await reservationReady;
    await expect(agentHost.registerAgentRun(sharedResource, linkedId, 'agent-run-raced', signal)).rejects.toThrow('R3_PROJECT_BUSY');
    releaseSwitch();
    await expect(heldSwitch).resolves.toBeUndefined();

    const linkedRun = await agentHost.registerAgentRun(sharedResource, linkedId, 'agent-run-linked', signal);
    let blockedAfterRunStart = false;
    const linkedSwitch = switchHost.withExclusive(sharedResource, 'switch-after-agent', signal, async (lease) => {
      blockedAfterRunStart = true;
      await lease.recordNotStarted();
    }, { kind: 'branch-switch', worktreeId: linkedId });
    await expect(linkedSwitch).rejects.toThrow('R3_PROJECT_BUSY');
    expect(blockedAfterRunStart).toBe(false);

    await linkedRun.release();
    await expect(switchHost.withExclusive(sharedResource, 'switch-after-safe-release', signal, async (lease) => {
      await lease.recordNotStarted();
      return true;
    }, { kind: 'branch-switch', worktreeId: linkedId })).resolves.toBe(true);

    await activeMainRun.release();
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
}, 60_000);
it.skipIf(process.platform !== 'win32')('migrates a coordinator database v1 without discarding its blocking owner row', async () => {
  let git: string | undefined;
  for (const candidate of gitCandidates) {
    try { execFileSync(candidate, ['--version'], { stdio: 'ignore', windowsHide: true }); git = candidate; break; }
    catch { /* try the next supported Git installation */ }
  }
  if (!git) throw new Error('test_git_installation_unavailable');

  const temporaryRoot = await mkdtemp(join(tmpdir(), 'codryn-r4-coordinator-v1-'));
  const repo = join(temporaryRoot, 'repo');
  await mkdir(repo);
  execFileSync(git, ['init', '--quiet', repo], { windowsHide: true });
  const commonDirReported = execFileSync(git, ['-C', repo, 'rev-parse', '--git-common-dir'], { encoding: 'utf8', windowsHide: true }).trim();
  const commonDir = await realpath(isAbsolute(commonDirReported) ? commonDirReported : join(repo, commonDirReported));
  const resource = await resolveGitResource(commonDir);
  const databasePath = join(temporaryRoot, 'legacy-coordination.sqlite');
  const legacy = new DatabaseSync(databasePath);
  legacy.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=FULL;
    CREATE TABLE git_resource_owner (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1),
      owner_token TEXT NOT NULL,
      operation_id TEXT NOT NULL,
      profile_id TEXT NOT NULL,
      host_pid INTEGER NOT NULL CHECK(host_pid > 0),
      host_creation_file_time TEXT NOT NULL,
      phase TEXT NOT NULL CHECK(phase IN ('reserved','prepared','stopped')),
      process_pid INTEGER,
      process_creation_file_time TEXT,
      CHECK((process_pid IS NULL) = (process_creation_file_time IS NULL))
    ) STRICT;
    PRAGMA user_version=1;
  `);
  legacy.prepare('INSERT INTO git_resource_owner VALUES(1,?,?,?,?,?,?,NULL,NULL)').run('legacy-token', 'legacy-operation', 'legacy-profile', process.pid, '134411200000000001', 'reserved');
  legacy.close();

  try {
    const coordinator = new GitResourceCoordinator({
      profileId: 'migration-profile',
      getCurrentProcessIdentity: async () => ({ pid: process.pid, creationFileTime: '134411200000000001' }),
      inspectProcess: async () => 'running',
      databasePathForResource: () => databasePath
    });
    await expect(coordinator.withExclusive(resource, 'must-remain-blocked', new AbortController().signal, async () => 'unexpected'))
      .rejects.toThrow('R3_PROJECT_BUSY');

    const migrated = new DatabaseSync(databasePath, { readOnly: true });
    try {
      expect(migrated.prepare('PRAGMA user_version').get()?.user_version).toBe(5);
      expect(migrated.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='git_resource_lock_evidence'").get()).toEqual({ name: 'git_resource_lock_evidence' });
      expect(migrated.prepare('SELECT owner_token, operation_id, profile_id, phase, process_pid, operation_kind, worktree_id FROM git_resource_owner WHERE singleton=1').get()).toEqual({
        owner_token: 'legacy-token',
        operation_id: 'legacy-operation',
        profile_id: 'legacy-profile',
        phase: 'reserved',
        process_pid: null,
        operation_kind: 'git-mutation',
        worktree_id: null
      });
      expect(migrated.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='git_resource_agent_run'").get()).toEqual({ name: 'git_resource_agent_run' });
    } finally { migrated.close(); }
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
}, 30_000);

it.skipIf(process.platform !== 'win32')('migrates a coordinator database v2 while preserving owner and agent-run rows', async () => {
  let git: string | undefined;
  for (const candidate of gitCandidates) {
    try { execFileSync(candidate, ['--version'], { stdio: 'ignore', windowsHide: true }); git = candidate; break; }
    catch { /* try the next supported Git installation */ }
  }
  if (!git) throw new Error('test_git_installation_unavailable');

  const temporaryRoot = await mkdtemp(join(tmpdir(), 'codryn-r4-coordinator-v2-'));
  const repo = join(temporaryRoot, 'repo');
  await mkdir(repo);
  execFileSync(git, ['init', '--quiet', repo], { windowsHide: true });
  const commonDirReported = execFileSync(git, ['-C', repo, 'rev-parse', '--git-common-dir'], { encoding: 'utf8', windowsHide: true }).trim();
  const commonDir = await realpath(isAbsolute(commonDirReported) ? commonDirReported : join(repo, commonDirReported));
  const resource = await resolveGitResource(commonDir);
  const databasePath = join(temporaryRoot, 'v2-coordination.sqlite');
  const legacy = new DatabaseSync(databasePath);
  legacy.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=FULL;
    CREATE TABLE git_resource_owner (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1), owner_token TEXT NOT NULL, operation_id TEXT NOT NULL,
      profile_id TEXT NOT NULL, host_pid INTEGER NOT NULL CHECK(host_pid > 0), host_creation_file_time TEXT NOT NULL,
      phase TEXT NOT NULL CHECK(phase IN ('reserved','prepared','stopped')),
      operation_kind TEXT NOT NULL CHECK(operation_kind IN ('git-mutation','branch-switch')), worktree_id TEXT,
      process_pid INTEGER, process_creation_file_time TEXT,
      CHECK((process_pid IS NULL) = (process_creation_file_time IS NULL)),
      CHECK((operation_kind='git-mutation') = (worktree_id IS NULL))
    ) STRICT;
    CREATE TABLE git_resource_agent_run (
      run_token TEXT PRIMARY KEY, worktree_id TEXT NOT NULL, run_id TEXT NOT NULL, profile_id TEXT NOT NULL,
      host_pid INTEGER NOT NULL CHECK(host_pid > 0), host_creation_file_time TEXT NOT NULL, UNIQUE(worktree_id,run_id)
    ) STRICT;
    PRAGMA user_version=2;
  `);
  legacy.prepare('INSERT INTO git_resource_owner VALUES(1,?,?,?,?,?,?,?,NULL,NULL,NULL)').run('v2-owner', 'v2-operation', 'legacy-profile', process.pid, '134411200000000001', 'reserved', 'git-mutation');
  legacy.prepare('INSERT INTO git_resource_agent_run VALUES(?,?,?,?,?,?)').run('v2-run-token', 'abc:123', 'legacy-run', 'legacy-profile', process.pid, '134411200000000001');
  legacy.close();

  try {
    const coordinator = new GitResourceCoordinator({
      profileId: 'migration-profile',
      getCurrentProcessIdentity: async () => ({ pid: process.pid, creationFileTime: '134411200000000001' }),
      inspectProcess: async () => 'running',
      databasePathForResource: () => databasePath
    });
    await expect(coordinator.withExclusive(resource, 'must-remain-blocked', new AbortController().signal, async () => 'unexpected'))
      .rejects.toThrow('R3_PROJECT_BUSY');
    const migrated = new DatabaseSync(databasePath, { readOnly: true });
    try {
      expect(migrated.prepare('PRAGMA user_version').get()?.user_version).toBe(5);
      expect(migrated.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='git_resource_lock_evidence'").get()).toEqual({ name: 'git_resource_lock_evidence' });
      expect(migrated.prepare('SELECT owner_token, operation_kind FROM git_resource_owner').get()).toEqual({ owner_token: 'v2-owner', operation_kind: 'git-mutation' });
      expect(migrated.prepare('SELECT run_token, run_id, worktree_id FROM git_resource_agent_run').get()).toEqual({ run_token: 'v2-run-token', run_id: 'legacy-run', worktree_id: 'abc:123' });
    } finally { migrated.close(); }
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
}, 30_000);
