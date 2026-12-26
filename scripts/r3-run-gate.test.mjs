import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { EventEmitter } from 'node:events';
import { runGate } from './r3-run-gate.mjs';

function fixture() {
  const child = Object.assign(new EventEmitter(), { pid: 12345 });
  const killer = new EventEmitter();
  const calls = [];
  const timers = new Map();
  let id = 0;
  mock.method(childProcess, 'spawn', (...args) => { calls.push(args); return calls.length === 1 ? child : killer; });
  syncBuiltinESMExports();
  mock.method(globalThis, 'setTimeout', (callback, ms) => { timers.set(++id, { callback, ms }); return id; });
  mock.method(globalThis, 'clearTimeout', key => timers.delete(key));
  let outcome;
  const promise = runGate('fixture.exe', [], { timeoutMs: 30 }).then(() => { outcome = 'ok'; }, error => { outcome = error.message; });
  const tick = async () => { await Promise.resolve(); await Promise.resolve(); };
  const fire = () => { const [key, timer] = timers.entries().next().value; timers.delete(key); timer.callback(); };
  return { child, killer, calls, timers, promise, tick, fire, outcome: () => outcome };
}

for (const order of ['child-first', 'killer-first']) {
  test(`timeout waits for both lifecycle witnesses: ${order}`, async () => {
    const f = fixture();
    try {
      f.fire(); await f.tick();
      assert.equal(f.outcome(), undefined, 'must not reject while owned processes are still terminating');
      assert.equal(f.calls[1][0], 'C:\\Windows\\System32\\taskkill.exe');
      assert.deepEqual(f.calls[1][1], ['/PID', '12345', '/T', '/F']);
      if (order === 'child-first') f.child.emit('exit', 0); else f.killer.emit('close', 0);
      await f.tick(); assert.equal(f.outcome(), undefined);
      if (order === 'child-first') f.killer.emit('close', 0); else f.child.emit('exit', 0);
      await f.promise;
      assert.equal(f.outcome(), 'R3_GATE_TIMEOUT');
      assert.equal(f.timers.size, 0);
    } finally { mock.restoreAll(); syncBuiltinESMExports(); }
  });
}

for (const scenario of ['kill-error', 'kill-nonzero', 'missing-pid', 'no-kill-close', 'no-child-exit']) {
  test(`bounded unconfirmed termination: ${scenario}`, async () => {
    const f = fixture();
    try {
      if (scenario === 'missing-pid') f.child.pid = undefined;
      f.fire();
      if (scenario === 'kill-error') f.killer.emit('error', new Error('private output'));
      if (scenario === 'kill-nonzero') f.killer.emit('close', 1);
      if (scenario === 'no-kill-close') f.child.emit('exit', 1);
      if (scenario === 'no-child-exit') f.killer.emit('close', 0);
      await f.tick();
      if (f.outcome() === undefined) f.fire();
      await f.promise;
      assert.equal(f.outcome(), 'R3_GATE_TERMINATION_UNCONFIRMED');
      assert.equal(f.timers.size, 0);
    } finally { mock.restoreAll(); syncBuiltinESMExports(); }
  });
}

for (const code of [0, 7]) {
  test(`ordinary exit ${code} clears deadline`, async () => {
    const f = fixture();
    try {
      f.child.emit('exit', code); await f.promise;
      assert.equal(f.outcome(), code === 0 ? 'ok' : 'R3_GATE_EXIT_7');
      assert.equal(f.timers.size, 0); assert.equal(f.calls.length, 1);
    } finally { mock.restoreAll(); syncBuiltinESMExports(); }
  });
}

test('spawn failure clears deadline', async () => {
  const f = fixture();
  try {
    f.child.emit('error', new Error('spawn failed')); await f.promise;
    assert.equal(f.outcome(), 'spawn failed'); assert.equal(f.timers.size, 0);
  } finally { mock.restoreAll(); syncBuiltinESMExports(); }
});

test('trusted cwd override and default are resolved', async () => {
  const { resolve } = await import('node:path');
  const f = fixture();
  try {
    assert.equal(f.calls[0][2].cwd, resolve('.'));
    f.child.emit('exit', 0); await f.promise;
    const pending = runGate('fixture.exe', [], { cwd: 'scripts' });
    assert.equal(f.calls[1][2].cwd, resolve('scripts'));
    f.killer.emit('exit', 0); await pending;
    assert.equal(f.timers.size, 0);
  } finally { mock.restoreAll(); syncBuiltinESMExports(); }
});

test('synchronous kill spawn failure is safely classified', async () => {
  const f = fixture();
  try {
    mock.method(childProcess, 'spawn', () => { throw new Error('private command detail'); });
    syncBuiltinESMExports();
    f.fire(); await f.promise;
    assert.equal(f.outcome(), 'R3_GATE_TERMINATION_UNCONFIRMED');
    assert.equal(f.timers.size, 0);
  } finally { mock.restoreAll(); syncBuiltinESMExports(); }
});

test('late lifecycle events after drain cannot change result or leak timer', async () => {
  const f = fixture();
  try {
    f.fire(); f.fire(); await f.promise;
    f.child.emit('exit', 0); f.killer.emit('close', 0); await f.tick();
    assert.equal(f.outcome(), 'R3_GATE_TERMINATION_UNCONFIRMED');
    assert.equal(f.timers.size, 0);
  } finally { mock.restoreAll(); syncBuiltinESMExports(); }
});
