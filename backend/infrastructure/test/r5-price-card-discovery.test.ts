import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { inspectProjectChecks } from '../src/typescript/project-check-discovery.js';

it('discovers the fixed Vitest config command without executing manifest scripts', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'codryn-r5-discovery-')));
  try {
    await mkdir(join(root, 'src'));
    await mkdir(join(root, 'node_modules', 'vitest'), { recursive: true });
    await writeFile(join(root, 'node_modules', 'vitest', 'vitest.mjs'), '');
    await writeFile(join(root, 'src', 'price.test.ts'), 'export const value = 1;\n');
    await writeFile(join(root, 'vitest.config.ts'), 'export default {};\n');
    await writeFile(join(root, 'tsconfig.json'), '{"include":["src"]}');
    const manifest = join(root, 'package.json');
    await writeFile(manifest, JSON.stringify({ scripts: { test: 'vitest run --config vitest.config.ts' } }));
    const signal = AbortSignal.timeout(15000);
    const discovery = await inspectProjectChecks(root, process.execPath, signal);
    expect(discovery.catalog.checks.find(check => check.kind === 'test')?.command?.args)
      .toEqual([join(root, 'node_modules', 'vitest', 'vitest.mjs'), 'run', '--config', 'vitest.config.ts', '--reporter=json']);
    await writeFile(manifest, JSON.stringify({ scripts: { test: 'vitest run --config vitest.config.ts && echo unsafe' } }));
    expect((await inspectProjectChecks(root, process.execPath, signal)).catalog.checks.find(check => check.kind === 'test')?.available).toBe(false);
  } finally { await rm(root, { recursive: true, force: true }); }
});
