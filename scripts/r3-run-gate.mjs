import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

// The execution deadline stops work immediately. The separate drain budget
// only observes termination; it never grants more execution time.
const terminationTimeoutMs = 5000;

export async function runGate(command, args, options = {}) {
  return new Promise((resolveRun, reject) => {
    const npm = command === 'npm.cmd';
    const environment = Object.fromEntries(Object.entries({ ...process.env, ...options.env })
      .filter(([, value]) => value !== undefined));
    const child = spawn(npm ? (process.env.ComSpec ?? 'cmd.exe') : command,
      npm ? ['/d', '/s', '/c', command, ...args] : args,
      { cwd: resolve(options.cwd ?? '.'), shell: false, windowsHide: true, stdio: 'inherit', env: environment });
    let timedOut = false;
    let settled = false;
    let childExited = false;
    let killerClosed = false;
    let cleanupTimer;
    const finish = error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(cleanupTimer);
      if (error) reject(error); else resolveRun();
    };
    const unconfirmed = () => finish(new Error('R3_GATE_TERMINATION_UNCONFIRMED'));
    const confirm = () => {
      if (childExited && killerClosed) finish(new Error('R3_GATE_TIMEOUT'));
    };
    const timer = setTimeout(() => {
      timedOut = true;
      cleanupTimer = setTimeout(unconfirmed, terminationTimeoutMs);
      if (!Number.isInteger(child.pid) || child.pid <= 0) { unconfirmed(); return; }
      try {
        const killer = spawn('C:\\Windows\\System32\\taskkill.exe',
          ['/PID', String(child.pid), '/T', '/F'],
          { shell: false, windowsHide: true, stdio: 'ignore' });
        killer.once('error', unconfirmed);
        killer.once('close', code => {
          if (code !== 0) { unconfirmed(); return; }
          killerClosed = true;
          confirm();
        });
      } catch { unconfirmed(); }
    }, options.timeoutMs ?? 600000);
    child.once('error', error => {
      if (timedOut) unconfirmed(); else finish(error);
    });
    child.once('exit', code => {
      childExited = true;
      if (timedOut) confirm();
      else finish(code === 0 ? undefined : new Error(`R3_GATE_EXIT_${code}`));
    });
  });
}
