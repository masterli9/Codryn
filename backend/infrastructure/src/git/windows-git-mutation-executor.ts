import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GitProcessIdentity, GitResourceLease } from './git-resource-coordinator.js';

export type GitInstallationLayout = 'mingw64' | 'ucrt64';
export interface VerifiedGitInstallation {
  readonly executable: string;
  readonly installRoot: string;
  readonly layout: GitInstallationLayout;
  readonly version: string;
  readonly sha256: string;
}
export interface WindowsGitMutationSpec {
  readonly executable: string;
  readonly expectedVersion: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly environment: Readonly<Record<string, string>>;
  readonly stdin?: Uint8Array;
  readonly index?: string;
  readonly timeoutMs: number;
  readonly maxOutputBytes: number;
}
export interface GitMutationResult {
  readonly status: 'completed' | 'failed' | 'cancelled' | 'timed_out' | 'unsupported' | 'indeterminate';
  readonly exitCode: number | null;
  readonly stdout: Buffer;
  readonly stderr: Buffer;
  readonly truncated: boolean;
  readonly durationMs: number;
  readonly processIdentity?: GitProcessIdentity;
  readonly failureCode?: string;
  readonly terminationConfirmed: boolean;
  readonly notStarted?: true;
}
export interface WindowsGitMutationExecutorOptions {
  readonly verifyExecutable: (executable: string) => Promise<VerifiedGitInstallation | null>;
  readonly shellPath?: string;
  readonly workerPath?: string;
  readonly jobPath?: string;
}

const MAX_ARGUMENTS = 128;
const MAX_ARGUMENT_BYTES = 16 * 1024;
export const privateGitIndexName = /^codryn-index-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
// The native helper uses the same ceiling, including the final newline of a commit message.
export const MAX_STDIN_BYTES = 16 * 1024 + 1;
const MAX_WIRE_BYTES = 64 * 1024;
const MAX_TIMEOUT_MS = 120_000;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
const SAFE_ENVIRONMENT = new Set(['PATH', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'TEMP', 'TMP', 'COMSPEC', 'PATHEXT', 'HOME', 'USERPROFILE']);
const workerDefault = fileURLToPath(new URL('../process/r4-git-worker.ps1', import.meta.url));
const jobDefault = fileURLToPath(new URL('../process/r4-git-job.cs', import.meta.url));

function result(status: GitMutationResult['status'], started: number, patch: Partial<GitMutationResult> = {}): GitMutationResult {
  return { status, exitCode: null, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0), truncated: false, durationMs: Date.now() - started, terminationConfirmed: false, ...patch };
}
async function noStart(lease: GitResourceLease, started: number, status: GitMutationResult['status'], failureCode: string, identity?: GitProcessIdentity): Promise<GitMutationResult> {
  try { await lease.recordNotStarted(identity); return result(status, started, { failureCode, terminationConfirmed: true, notStarted: true, ...(identity ? { processIdentity: identity } : {}) }); }
  catch { return result('indeterminate', started, { failureCode: 'lease_not_started_unrecorded' }); }
}
function validRequest(spec: WindowsGitMutationSpec): boolean {
  if (!spec || !isAbsolute(spec.executable) || basename(spec.executable).toLowerCase() !== 'git.exe' || !isAbsolute(spec.cwd)) return false;
  if (!Array.isArray(spec.args) || spec.args.length < 1 || spec.args.length > MAX_ARGUMENTS || spec.args.some((v) => typeof v !== 'string' || v.includes('\0'))) return false;
  if (Buffer.byteLength(JSON.stringify(spec.args), 'utf8') > MAX_ARGUMENT_BYTES) return false;
  if (!Number.isInteger(spec.timeoutMs) || spec.timeoutMs < 1 || spec.timeoutMs > MAX_TIMEOUT_MS) return false;
  if (!Number.isInteger(spec.maxOutputBytes) || spec.maxOutputBytes < 1 || spec.maxOutputBytes > MAX_OUTPUT_BYTES) return false;
  if (!/^git version \d+\.\d+(?:\.\d+)?(?:\.windows\.\d+)?$/i.test(spec.expectedVersion)) return false;
  if (!spec.environment || Object.entries(spec.environment).some(([key, value]) => !SAFE_ENVIRONMENT.has(key.toUpperCase()) || typeof value !== 'string' || value.includes('\0') || Buffer.byteLength(value, 'utf8') > 32767)) return false;
  if (spec.index !== undefined && (typeof spec.index !== 'string' || !/^[a-z]:\\/iu.test(spec.index)
    || spec.index.includes('\0') || !privateGitIndexName.test(basename(spec.index)))) return false;
  return spec.stdin === undefined || (spec.stdin instanceof Uint8Array && spec.stdin.byteLength <= MAX_STDIN_BYTES);
}
function validProof(path: string, version: string, proof: VerifiedGitInstallation | null): proof is VerifiedGitInstallation {
  if (!proof || proof.version !== version || proof.executable !== path || !/^[a-f0-9]{64}$/i.test(proof.sha256)) return false;
  if (!isAbsolute(proof.executable) || !isAbsolute(proof.installRoot) || !['mingw64', 'ucrt64'].includes(proof.layout)) return false;
  const expected = join(proof.installRoot, proof.layout, 'bin', 'git.exe');
  return proof.executable.toLowerCase() === expected.toLowerCase();
}
function externalAssetPath(value: string): string {
  return value.includes('.asar' + sep) ? value.replace('.asar' + sep, '.asar.unpacked' + sep) : value;
}
export function protectedGitEnvironment(source: Record<string, string | undefined> = process.env): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) if (SAFE_ENVIRONMENT.has(key.toUpperCase()) && value !== undefined) out[key] = value;
  return out;
}
async function hashFile(path: string): Promise<string> {
  const hash = createHash('sha256');
  await new Promise<void>((resolveHash, reject) => {
    const stream = createReadStream(path);
    stream.on('data', (chunk: Buffer | string) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', resolveHash);
  });
  return hash.digest('hex');
}
export async function verifyGitInstallation(executable: string): Promise<VerifiedGitInstallation | null> {
  try {
    const canonical = await realpath(executable);
    const layout = basename(dirname(dirname(canonical))).toLowerCase();
    if ((layout !== 'mingw64' && layout !== 'ucrt64') || basename(dirname(canonical)).toLowerCase() !== 'bin' || basename(canonical).toLowerCase() !== 'git.exe') return null;
    const installRoot = dirname(dirname(dirname(canonical)));
    const programFiles = [process.env.ProgramFiles, process.env.ProgramW6432, 'C:\\Program Files'].filter((value): value is string => Boolean(value));
    const trustedGitRoots = new Set(programFiles.map((root) => join(root, 'Git').toLowerCase()));
    const trustedWindowsApps = programFiles.some((programRoot) => {
      const windowsAppsRoot = join(programRoot, 'WindowsApps');
      const suffix = relative(windowsAppsRoot, installRoot).split(sep).filter(Boolean);
      return suffix.length === 4 && /^OpenAI\.CodexPrimaryRuntime\./i.test(suffix[0] ?? '')
        && suffix[1]?.toLowerCase() === 'dependencies' && suffix[2]?.toLowerCase() === 'native' && suffix[3]?.toLowerCase() === 'git';
    });
    if (!trustedGitRoots.has(installRoot.toLowerCase()) && !trustedWindowsApps) return null;
    const file = await stat(canonical);
    if (!file.isFile()) return null;
    const child = spawnSync(canonical, ['--version'], { windowsHide: true, shell: false, encoding: 'buffer', timeout: 3_000, maxBuffer: 4_096, env: protectedGitEnvironment() });
    const version = Buffer.isBuffer(child.stdout) ? child.stdout.toString('utf8').trim() : '';
    if (child.error || child.status !== 0 || !/^git version \d+\.\d+(?:\.\d+)?(?:\.windows\.\d+)?$/i.test(version)) return null;
    return { executable: canonical, installRoot, layout, version, sha256: await hashFile(canonical) };
  } catch { return null; }
}

export async function verifiedGitExecutable(command: string): Promise<string> {
  const canonical = await realpath(command);
  const folder = dirname(canonical);
  const installRoot = dirname(folder);
  for (const candidate of [canonical, join(installRoot, 'mingw64', 'bin', 'git.exe'), join(installRoot, 'ucrt64', 'bin', 'git.exe')]) {
    const proof = await verifyGitInstallation(candidate);
    if (proof) return proof.executable;
  }
  throw new Error('R4_GIT_RESOURCE_UNAVAILABLE');
}

interface WorkerMessage { type: string; [key: string]: unknown }
export class WindowsGitMutationExecutor {
  private readonly verifyExecutable: WindowsGitMutationExecutorOptions['verifyExecutable'];
  private readonly shellPath: string;
  private readonly workerPath: string;
  private readonly jobPath: string;
  constructor(options: WindowsGitMutationExecutorOptions) {
    if (typeof options?.verifyExecutable !== 'function') throw new Error('git_verifier_required');
    this.verifyExecutable = options.verifyExecutable;
    this.shellPath = options.shellPath ?? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    this.workerPath = externalAssetPath(options.workerPath ?? workerDefault);
    this.jobPath = externalAssetPath(options.jobPath ?? jobDefault);
  }
  async run(spec: WindowsGitMutationSpec, lease: GitResourceLease, signal: AbortSignal, beforeStart?: () => Promise<void>): Promise<GitMutationResult> {
    const started = Date.now();
    if (!validRequest(spec)) return noStart(lease, started, 'failed', 'invalid_request');
    if (process.platform !== 'win32') return noStart(lease, started, 'unsupported', 'unsupported_platform');
    if (signal.aborted) return noStart(lease, started, 'cancelled', 'cancelled');
    const executable = await realpath(spec.executable).catch(() => '');
    const cwd = await realpath(spec.cwd).catch(() => '');
    if (!executable || !cwd || executable.toLowerCase() !== spec.executable.toLowerCase()) return noStart(lease, started, 'unsupported', 'path_not_canonical');
    let proof: VerifiedGitInstallation | null;
    try { proof = await this.verifyExecutable(executable); } catch { proof = null; }
    if (!validProof(executable, spec.expectedVersion, proof)) return noStart(lease, started, 'unsupported', 'installation_unverified');
    if (await hashFile(executable).catch(() => '') !== proof.sha256.toLowerCase()) return noStart(lease, started, 'unsupported', 'binary_identity_changed');
    const wire = Buffer.from(JSON.stringify({ executable, proof, args: spec.args, cwd, environment: spec.environment, index: spec.index, stdin: Buffer.from(spec.stdin ?? []).toString('base64'), timeoutMs: spec.timeoutMs, maxOutputBytes: spec.maxOutputBytes }), 'utf8').toString('base64');
    if (Buffer.byteLength(wire, 'ascii') > MAX_WIRE_BYTES) return noStart(lease, started, 'failed', 'request_too_large');
    let child;
    try {
      child = spawn(this.shellPath, ['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',this.workerPath,'-JobPath',this.jobPath], { cwd, env: protectedGitEnvironment(), windowsHide: true, shell: false, stdio: ['pipe','pipe','pipe'] });
    } catch { return noStart(lease, started, 'failed', 'worker_start_failed'); }
    let pending = '';
    let stdout = Buffer.alloc(0); let stderr = Buffer.alloc(0); let identity: GitProcessIdentity | undefined;
    let prepared = false; let preparePromise: Promise<void> | undefined; let provenStopped = false; let workerNotStarted = false; let workerNoStartIdentity: GitProcessIdentity | undefined; let exitCode: number | null = null; let workerFailed = false; let workerStartFailed = false; let workerFailureCode = 'worker_protocol_failed'; let stopReason = 'completed'; let reportedTruncated = false;
    child.on('error', () => { workerFailed = true; workerStartFailed = true; workerFailureCode = 'worker_start_failed'; });
    child.stdin.on('error', () => { workerFailed = true; workerFailureCode = 'worker_control_pipe_failed'; });
    const send = (value: string) => { if (!child.stdin.destroyed && child.stdin.writable) child.stdin.write(`${value}\n`, 'utf8', (error) => { if (error) { workerFailed = true; workerFailureCode = 'worker_control_pipe_failed'; } }); };
    send(wire);
    child.stderr.on('data', () => { /* Worker stderr is intentionally not surfaced; it may contain local paths. */ });
    const consume = (chunk: Buffer) => {
      pending += chunk.toString('utf8');
      for (;;) {
        const index = pending.indexOf('\n'); if (index < 0) break;
        const line = pending.slice(0, index); pending = pending.slice(index + 1);
        let message: WorkerMessage; try { message = JSON.parse(line) as WorkerMessage; } catch { workerFailed = true; continue; }
        if (message.type === 'prepared' && !prepared && typeof message.pid === 'number' && typeof message.creationFileTime === 'string') {
          const processIdentity: GitProcessIdentity = { pid: message.pid, creationFileTime: message.creationFileTime };
          identity = processIdentity;
          preparePromise = Promise.resolve().then(async () => {
            await beforeStart?.();
            await lease.recordPrepared(processIdentity);
          }).then(() => { prepared = true; if (!signal.aborted) send('start'); else send('cancel'); }, () => { workerNotStarted = true; workerNoStartIdentity = processIdentity; send('cancel'); });
        } else if (message.type === 'output' && typeof message.stream === 'string' && typeof message.data === 'string') {
          const bytes = Buffer.from(message.data, 'base64'); if (message.stream === 'stdout') stdout = Buffer.concat([stdout, bytes]); else if (message.stream === 'stderr') stderr = Buffer.concat([stderr, bytes]);
        } else if (message.type === 'result') {
          exitCode = typeof message.exitCode === 'number' ? message.exitCode : null;
          provenStopped = message.terminationConfirmed === true;
          stopReason = typeof message.stopReason === 'string' ? message.stopReason : 'unknown';
          reportedTruncated = message.truncated === true;
        } else if (message.type === 'not_started' && message.terminationConfirmed === true && typeof message.pid === 'number' && typeof message.creationFileTime === 'string') {
          workerNotStarted = true; provenStopped = true; workerNoStartIdentity = { pid: message.pid, creationFileTime: message.creationFileTime };
        } else if (message.type === 'error' && typeof message.code === 'string' && /^worker_failed_[A-Za-z0-9_]+$/.test(message.code)) { workerFailed = true; workerFailureCode = message.code; workerNotStarted = message.safeNotStarted === true; }
        else workerFailed = true;
      }
    };
    child.stdout.on('data', consume);
    let abort: (() => void) | undefined;
    const abortPromise = new Promise<void>((resolveAbort) => { abort = () => { send('cancel'); resolveAbort(); }; signal.addEventListener('abort', abort, { once: true }); });
    const closed = new Promise<void>((resolveClose) => child.once('close', () => resolveClose()));
    const workerWatchdogMs = spec.timeoutMs + 15_000;
    const timedOut = new Promise<void>((resolveTimeout) => { const timer = setTimeout(() => { send('cancel'); resolveTimeout(); }, workerWatchdogMs); void closed.finally(() => clearTimeout(timer)); });
    await Promise.race([closed, abortPromise, timedOut]);
    if (child.exitCode === null && child.signalCode === null) { child.stdin.end(); await closed; }
    if (abort) signal.removeEventListener('abort', abort);
    if (preparePromise) await preparePromise;
    if (identity && !prepared && !workerNotStarted && !provenStopped) {
      const observation = await inspectProcess(identity);
      if (observation === 'stopped' || observation === 'reused') { workerNotStarted = true; workerNoStartIdentity = identity; provenStopped = true; }
    }
    if (!workerNotStarted && identity && provenStopped) {
      try { await lease.recordStopped(identity); } catch { return result('indeterminate', started, { exitCode, stdout, stderr, processIdentity: identity, terminationConfirmed: true, failureCode: 'lease_stop_unrecorded' }); }
    }
    if (workerStartFailed && !identity) return noStart(lease, started, 'failed', 'worker_start_failed');
    if (workerNotStarted) return noStart(lease, started, 'failed', workerFailureCode, workerNoStartIdentity);
    if (!provenStopped) return result('indeterminate', started, { exitCode, stdout, stderr, ...(identity ? { processIdentity: identity } : {}), failureCode: workerFailed ? workerFailureCode : 'termination_unconfirmed' });
    if (workerFailed || !identity || !prepared) return result('failed', started, { exitCode, stdout, stderr, ...(identity ? { processIdentity: identity } : {}), terminationConfirmed: true, failureCode: workerFailureCode });
    if (signal.aborted || stopReason === 'cancelled') return result('cancelled', started, { exitCode, stdout, stderr, processIdentity: identity, terminationConfirmed: true, truncated: reportedTruncated });
    if (stopReason === 'timed_out') return result('timed_out', started, { exitCode, stdout, stderr, processIdentity: identity, terminationConfirmed: true, truncated: reportedTruncated });
    return result(exitCode === 0 && stopReason === 'completed' ? 'completed' : 'failed', started, { exitCode, stdout, stderr, processIdentity: identity, terminationConfirmed: true, truncated: reportedTruncated, ...(stopReason !== 'completed' ? { failureCode: stopReason } : {}) });
  }
}

let currentIdentity: Promise<GitProcessIdentity> | undefined;
export async function getCurrentProcessIdentity(): Promise<GitProcessIdentity> {
  if (process.platform !== 'win32') throw new Error('process_identity_unsupported');
  currentIdentity ??= getProcessIdentity(process.pid).then(identity => Object.freeze(identity))
    .catch(error => { currentIdentity = undefined; throw error; });
  return currentIdentity;
}
export async function getProcessIdentity(pid: number): Promise<GitProcessIdentity> {
  if (process.platform !== 'win32' || !Number.isInteger(pid) || pid <= 0) throw new Error('process_identity_unsupported');
  const { creationFileTime } = await inspectViaWorker({ mode: 'identity', pid });
  if (typeof creationFileTime !== 'string' || !/^\d+$/.test(creationFileTime)) throw new Error('process_identity_unknown');
  return { pid, creationFileTime };
}
export async function inspectProcess(identity: GitProcessIdentity): Promise<'running' | 'stopped' | 'reused' | 'unknown'> {
  if (process.platform !== 'win32' || !Number.isInteger(identity?.pid) || identity.pid <= 0 || !/^\d+$/.test(identity.creationFileTime)) return 'unknown';
  try { const result = await inspectViaWorker({ mode: 'inspect', pid: identity.pid, creationFileTime: identity.creationFileTime }); return result.status as 'running'|'stopped'|'reused'|'unknown'; }
  catch { return 'unknown'; }
}
async function inspectViaWorker(input: Record<string, unknown>): Promise<Record<string, unknown>> {
  const shell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const worker = externalAssetPath(workerDefault); const job = externalAssetPath(jobDefault);
  const child = spawn(shell, ['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',worker,'-JobPath',job,'-CommandJson',Buffer.from(JSON.stringify(input)).toString('base64')], { windowsHide: true, shell: false, stdio: ['ignore','pipe','ignore'], env: protectedGitEnvironment() });
  const chunks: Buffer[] = []; child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
  const exit = await new Promise<number | null>((resolveExit, reject) => {
    const timer = setTimeout(() => { child.kill(); reject(new Error('identity_helper_timeout')); }, 10_000);
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => { clearTimeout(timer); resolveExit(code); });
  });
  if (exit !== 0) throw new Error('identity_helper_failed');
  const lines = Buffer.concat(chunks).toString('utf8').trim().split(/\r?\n/); const value = JSON.parse(lines.at(-1) ?? 'null') as Record<string, unknown>;
  if (value.type !== 'inspection') throw new Error('identity_helper_protocol'); return value;
}
