import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

/** Use the same TS resolution as packaging, while keeping native assets at
 * their source location for this source-only process ownership probe. */
export async function bundleGitProbe(directory: string): Promise<string> {
  const source = join(process.cwd(), 'backend', 'infrastructure', 'src', 'git');
  const outfile = join(directory, 'git-ownership-probe.mjs');
  const executor = join(source, 'windows-git-mutation-executor.ts').replaceAll('\\', '/');
  const coordinator = join(source, 'git-resource-coordinator.ts').replaceAll('\\', '/');
  await build({
    stdin: {
      contents: `export { WindowsGitMutationExecutor, getCurrentProcessIdentity, getProcessIdentity, inspectProcess } from ${JSON.stringify(executor)};
export { GitResourceCoordinator, resolveGitResource } from ${JSON.stringify(coordinator)};`,
      resolveDir: process.cwd(), sourcefile: 'git-ownership-probe.ts', loader: 'ts'
    },
    outfile, bundle: true, platform: 'node', format: 'esm', target: 'node24', logLevel: 'silent',
    define: { 'import.meta.url': JSON.stringify(pathToFileURL(executor).href) }
  });
  return pathToFileURL(outfile).href;
}
