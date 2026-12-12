import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { join, win32 } from 'node:path';

type Worker = ChildProcessByStdio<Writable, Readable, null>;
interface Pending { resolve(value: boolean): void; timer: ReturnType<typeof setTimeout> }
interface ProbeOptions { readonly script?: string; readonly timeoutMs?: number; readonly idleMs?: number }

const workerScript = `while (($line = [Console]::In.ReadLine()) -ne $null) {
  $parts = $line.Split('|')
  if ($parts.Length -ne 2 -or $parts[0] -notmatch '^\\d{1,15}$' -or $parts[1] -notmatch '^[A-Za-z]:\\\\$') { break }
  $result = '0'
  try { if ([System.IO.DriveInfo]::new($parts[1]).DriveType -eq [System.IO.DriveType]::Fixed) { $result = '1' } } catch { }
  [Console]::Out.WriteLine($parts[0] + '|' + $result)
  [Console]::Out.Flush()
}`;

/** Each request queries the drive anew; no drive type is cached. */
export class WindowsFixedVolumeProbe {
  private child: Worker | undefined;
  private readonly pending = new Map<string, Pending>();
  private buffer = '';
  private nextId = 0;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly timeoutMs: number;
  private readonly idleMs: number;
  private readonly script: string;

  constructor(options: ProbeOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.idleMs = options.idleMs ?? 30_000;
    this.script = options.script ?? workerScript;
  }

  async isFixed(root: string): Promise<boolean> {
    if (process.platform !== 'win32' || !/^[A-Za-z]:\\$/u.test(root) || this.pending.size >= 64) return false;
    if (this.nextId >= 999_999_999_999_999) return false;
    if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = undefined; }
    const child = this.child ?? this.start();
    if (!child) return false;
    const id = String(++this.nextId);
    return new Promise(resolve => {
      const timer = setTimeout(() => this.stop(child), this.timeoutMs);
      this.pending.set(id, { resolve, timer });
      try { child.stdin.write(`${id}|${root}\n`, error => { if (error) this.stop(child); }); }
      catch { this.stop(child); }
    });
  }

  close(): void { this.stop(this.child); }

  private start(): Worker | undefined {
    const system = process.env.SystemRoot ?? process.env.WINDIR;
    if (!system || !win32.isAbsolute(system)) return undefined;
    let child: Worker;
    try {
      child = spawn(join(system, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
        ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', this.script], {
          windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'ignore'],
          env: { SystemRoot: system, WINDIR: system }
        });
    } catch { return undefined; }
    this.child = child;
    child.unref();
    for (const stream of [child.stdin, child.stdout]) {
      const unref: unknown = Reflect.get(stream, 'unref');
      if (typeof unref === 'function') unref.call(stream);
      stream.on('error', () => this.stop(child));
    }
    child.once('error', () => this.stop(child));
    child.once('close', () => this.stop(child));
    child.stdout.on('data', (bytes: Buffer) => this.receive(child, bytes));
    return child;
  }

  private receive(child: Worker, bytes: Buffer): void {
    if (child !== this.child) return;
    this.buffer += bytes.toString('utf8');
    if (this.buffer.length > 8192) { this.stop(child); return; }
    for (;;) {
      const end = this.buffer.indexOf('\n');
      if (end < 0) break;
      const line = this.buffer.slice(0, end).trimEnd();
      this.buffer = this.buffer.slice(end + 1);
      const match = /^(\d{1,15})\|([01])$/u.exec(line);
      const item = match?.[1] ? this.pending.get(match[1]) : undefined;
      if (!item || !match?.[1]) { this.stop(child); return; }
      this.pending.delete(match[1]);
      clearTimeout(item.timer);
      item.resolve(match[2] === '1');
    }
    if (!this.pending.size && !this.idleTimer) {
      this.idleTimer = setTimeout(() => this.stop(child), this.idleMs);
      this.idleTimer.unref();
    }
  }

  private stop(child: Worker | undefined): void {
    if (!child || child !== this.child) return;
    this.child = undefined;
    this.buffer = '';
    if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = undefined; }
    child.stdin.destroy(); child.stdout.destroy();
    if (child.exitCode === null && child.signalCode === null) { try { child.kill(); } catch { /* Fail closed. */ } }
    for (const item of this.pending.values()) { clearTimeout(item.timer); item.resolve(false); }
    this.pending.clear();
  }
}

const volumeProbe = new WindowsFixedVolumeProbe();
export const isFixedLocalVolume = (root: string): Promise<boolean> => volumeProbe.isFixed(root);
