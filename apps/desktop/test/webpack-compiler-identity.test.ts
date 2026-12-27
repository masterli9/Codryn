import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import webpack from 'webpack';
import type { Configuration } from 'webpack';
import { CodrynWebpackCompilerIdentityPlugin } from '../webpack.compiler-identity-plugin.js';

it('separates Forge hot-update identities while preserving dependencies between groups', async () => {
  const plugin = new CodrynWebpackCompilerIdentityPlugin();
  const config = (group: string, filename: string, dependencies: string[]): Configuration => ({
    mode: 'development',
    name: group,
    dependencies,
    entry: { main_window: './not-executed.js' },
    output: { path: resolve('.r3-artifacts/compiler-identity-test'), filename },
    cache: false,
    plugins: [plugin]
  });
  // Deliberately construct the dependent group first to cover forward references.
  const compiler = webpack([
    config('group_1', '[name]/index.js', ['group_0']),
    config('group_1', '[name]/preload.cjs', ['group_0']),
    config('group_0', '[name]/index.js', []),
    config('group_0', '[name]/preload.cjs', [])
  ]);
  try {
    const names = compiler.compilers.map((child) => child.name);
    expect(new Set(names).size).toBe(4);
    for (const child of compiler.compilers) {
      expect(child.options.name).toBe(child.name);
    }
    for (const child of compiler.compilers.slice(0, 2)) {
      expect(child.options.dependencies).toEqual(names.slice(2));
    }
    let dependencyError: Error | null | undefined;
    expect(compiler.validateDependencies((error) => { dependencyError = error; })).toBe(true);
    expect(dependencyError).toBeUndefined();
  } finally {
    await new Promise<void>((done, reject) => {
      compiler.close((error) => { if (error) reject(error); else done(); });
    });
  }
});
