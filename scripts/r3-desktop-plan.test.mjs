import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { planDesktopPhases } from './r3-desktop-plan.mjs';

const files = ['tests/desktop/r4-git.test.ts','tests/desktop/r3-workflow.test.ts',
  'tests/desktop/r3-adverse.test.ts','tests/desktop/r4-questions.test.ts'];

test('partitions every desktop file into R3 and R4 while retaining the existing phase budget', () => {
  const phases = planDesktopPhases(files);
  assert.deepEqual(phases.map(p => p.id), ['r3','r4']);
  assert.deepEqual(phases.flatMap(p => p.files).sort(), [...files].sort());
  assert.ok(phases.every(p => p.timeoutMs === 600000));
  assert.ok(phases[0].files.every(file => file.startsWith('tests/desktop/r3-')));
  assert.ok(phases[1].files.every(file => file.startsWith('tests/desktop/r4-')));
});

test('does not silently drop a newly named desktop group', () => {
  assert.throws(() => planDesktopPhases([...files,'tests/desktop/r5-new.test.ts']), /R3_DESKTOP_PLAN_INVALID/);
});

test('includes the explicit price-card gate without dropping R3 or R4', () => {
  const all=[...files,'tests/desktop/r5-price-card.test.ts'];
  const phases=planDesktopPhases(all);
  assert.deepEqual(phases.map(p=>p.id),['r3','r4','r5']);
  assert.deepEqual(phases.flatMap(p=>p.files).sort(),all.sort());
  assert.deepEqual(phases[2].files,['tests/desktop/r5-price-card.test.ts']);
  assert.equal(phases[2].timeoutMs,600000);
});

test('rejects duplicate or outside test paths instead of claiming complete coverage', () => {
  assert.throws(() => planDesktopPhases([...files,files[0]]), /R3_DESKTOP_PLAN_INVALID/);
  assert.throws(() => planDesktopPhases([...files,'../outside/r4-test.test.ts']), /R3_DESKTOP_PLAN_INVALID/);
});

test('requires both release groups before the current desktop gate can pass', () => {
  assert.throws(() => planDesktopPhases(files.filter(file => file.includes('/r3-'))), /R3_DESKTOP_PLAN_INVALID/);
});
