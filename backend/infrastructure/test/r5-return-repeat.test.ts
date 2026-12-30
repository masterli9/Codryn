import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { beforeAll, afterAll, expect, it } from 'vitest';
import { createR2Project, gitFixtureEnvironment } from '@codryn/test-support';
import { createR2Infrastructure } from '../src/create-r2-infrastructure.js';
import { SqliteAgentRunStore } from '../src/persistence/sqlite-agent-run-store.js';
import { SqliteToolCallStore } from '../src/persistence/sqlite-tool-call-store.js';
import { SqliteMutationJournal } from '../src/persistence/sqlite-mutation-journal.js';
import { ContentBlobStore } from '../src/filesystem/content-blob-store.js';

const enabled = process.env.CODRYN_R5_RETURN_REPEAT === '1';
const run = promisify(execFile);
const paths = ['src/PriceCard.tsx', 'src/price.ts', 'src/price.test.ts', 'src/PriceCard.test.tsx'];
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
let fixture: Awaited<ReturnType<typeof createR2Project>>;
let infra: Awaited<ReturnType<typeof createR2Infrastructure>>;
let db: DatabaseSync;
let index: Buffer, head: string, status: string;
let failed = false;
const before = new Map<string, Buffer>(), after = new Map<string, Buffer>();
const clock = { now: () => new Date().toISOString() }, ids = { next: randomUUID };
const git = async (args: string[]) => (await run('git', args, { cwd: fixture.root, env: gitFixtureEnvironment(), windowsHide: true, timeout: 5000 })).stdout;

beforeAll(async () => {
  if (!enabled) return;
  fixture = await createR2Project('git');
  await mkdir(join(fixture.root, 'src'));
  for (const path of paths) {
    before.set(path, await readFile(resolve('tests/support/fixtures/r5-price-card/initial', path)));
    after.set(path, await readFile(resolve('tests/support/fixtures/r5-price-card/reference', path)));
    await writeFile(join(fixture.root, path), before.get(path) ?? Buffer.alloc(0));
  }
  await git(['add', '--', ...paths]); await git(['commit', '-m', 'Price card return fixture']);
  await writeFile(join(fixture.root, 'user-note.txt'), 'Preserved user work\n');
  infra = await createR2Infrastructure({ projectRoot: fixture.root, userDataPath: fixture.userData, scenario: 'change-verify-return' });
  db = new DatabaseSync(join(fixture.userData, 'codryn.sqlite'));
  index = await readFile(join(fixture.root, '.git/index')); head = await git(['rev-parse', 'HEAD']); status = await git(['status', '--porcelain=v1', '-z']);
}, 60000);

afterAll(async () => { if (!enabled) return; db?.close(); infra?.close(); await fixture?.close(); }, 60000);

for (let attempt = 1; attempt <= 10; attempt++) it.skipIf(!enabled)(`native PriceCard return ${attempt}/10`, async context => {
  if (failed) { context.skip(); return; }
  const started = Date.now(), runId = randomUUID(), requestId = randomUUID(), now = clock.now();
  const event = (eventType: string, payload: Record<string, string>) => ({ eventId: randomUUID(), eventType, eventVersion: 1 as const, correlationId: requestId, occurredAt: clock.now(), source: 'core' as const, sessionId: runId, payload });
  let setId: string | undefined;
  try {
    // Explicit fixture preparation, not an agent run or proof of the complete fake scenario.
    await new SqliteAgentRunStore(db).createWithInitialEvent({ runId, requestId, state: 'completed', task: 'Prepared return-only fixture', maxSteps: 1, stepCount: 0, adapterId: 'fixture', modelId: 'none', createdAt: now, updatedAt: now }, event('agent_run.completed', { runId }));
    setId = await infra.changes.changeSets.open(infra.projectId, runId);
    const calls = new SqliteToolCallStore(db), journal = new SqliteMutationJournal(db, clock, ids), blobs = new ContentBlobStore(fixture.userData);
    for (const path of paths) {
      const original = before.get(path), changed = after.get(path);
      if (!original || !changed) throw new Error('Missing fixture bytes');
      expect(await readFile(join(fixture.root, path))).toEqual(original);
      const callId = randomUUID();
      await calls.createWithInitialEvent({ callId, runId, projectId: infra.projectId, toolId: 'file.patch', toolVersion: 1, state: 'succeeded', arguments: { fixture: true }, createdAt: now, updatedAt: now }, event('tool_call.succeeded', { callId }));
      await writeFile(join(fixture.root, path), changed);
      const operationId = randomUUID();
      await journal.prepare({ operationId, state: 'prepared', entry: { id: randomUUID(), setId, projectId: infra.projectId, runId, callId, sequence: await infra.changes.changeSets.reserveSequence(setId), path, beforeHash: hash(original), afterHash: hash(changed), beforeBlob: await blobs.put(original), afterBlob: await blobs.put(changed), kind: 'patch', reversesId: null } });
      await journal.confirm(operationId);
    }
    await infra.changes.changeSets.seal(setId);
    const result = await infra.changes.revert.execute({ setId, requestId }, AbortSignal.timeout(10000));
    const audit = db.prepare('SELECT state,error_code,safe_result_json FROM tool_calls WHERE run_id=? AND tool_id=? ORDER BY created_at').all(runId, 'change.revert');
    await writeFile(resolve(`.r3-artifacts/r5-return-only-${attempt}.json`), JSON.stringify({ attempt, result, audit, durationMs: Date.now() - started }, null, 2));
    expect(result.status).toBe('reverted'); expect(result.revertedIds).toHaveLength(4);
    expect(audit).toHaveLength(4); expect(audit.every(row => row.state === 'succeeded' && row.error_code === null)).toBe(true);
    for (const path of paths) expect(await readFile(join(fixture.root, path))).toEqual(before.get(path));
    expect(await readFile(join(fixture.root, '.git/index'))).toEqual(index);
    expect(await git(['rev-parse', 'HEAD'])).toBe(head); expect(await git(['status', '--porcelain=v1', '-z'])).toBe(status);
    expect(await readFile(join(fixture.root, 'user-note.txt'), 'utf8')).toBe('Preserved user work\n');
    console.info(JSON.stringify({ attempt, outcome: 'passed', durationMs: Date.now() - started }));
  } catch (error) {
    failed = true;
    await writeFile(resolve(`.r3-artifacts/r5-return-only-${attempt}-failure.json`), JSON.stringify({ attempt, setId, audit: db.prepare('SELECT state,error_code FROM tool_calls WHERE run_id=? AND tool_id=?').all(runId, 'change.revert') }));
    throw error;
  }
}, 60000);
