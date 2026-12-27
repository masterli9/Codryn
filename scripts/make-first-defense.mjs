import { readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { repositoryRoot, verifyFirstDefenseSource } from './first-defense-source.mjs';
import { runGate } from './r3-run-gate.mjs';

process.chdir(repositoryRoot);
if (process.platform !== 'win32') throw new Error('FIRST_DEFENSE_WINDOWS_REQUIRED');
const { verifyBuild, fileHash } = await import('./r3-build-identity.mjs');
const currentBuild = () => verifyBuild().catch(() => { throw new Error('FIRST_DEFENSE_BUILD_STALE: nejprve spusťte npm run package, potom npm run make'); });
const source = await verifyFirstDefenseSource();
const before = await currentBuild();
const startedAt = new Date().toISOString();
await runGate(process.execPath, [join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), 'run', 'make', '--workspace', '@codryn/desktop', '--', '--from-package'], { cwd: repositoryRoot, timeoutMs: 1200000 });
const artifacts = [];
async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) throw new Error('FIRST_DEFENSE_ARTIFACT_ALIAS');
    const file = join(directory, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (entry.isFile()) {
      const info = await stat(file);
      if (info.mtimeMs >= Date.parse(startedAt)) artifacts.push({ path: relative(repositoryRoot, file).replaceAll('\\', '/'), bytes: info.size, sha256: await fileHash(file) });
    }
  }
}
const output = join(repositoryRoot, 'apps/desktop/out/make');
await walk(output);
if (!artifacts.some(file => file.path.toLowerCase().endsWith('.exe')) || !artifacts.some(file => file.path.toLowerCase().endsWith('.zip'))) throw new Error('FIRST_DEFENSE_FRESH_EXE_AND_ZIP_REQUIRED');
const after = await currentBuild();
const sourceAfter = await verifyFirstDefenseSource();
if (JSON.stringify(before) !== JSON.stringify(after) || JSON.stringify(source) !== JSON.stringify(sourceAfter)) throw new Error('FIRST_DEFENSE_SOURCE_CHANGED_DURING_MAKE');
const provenance = { schemaVersion: 1, startedAt, finishedAt: new Date().toISOString(), ...source, sourceHash: after.sourceHash, exeHash: after.exeHash, asarHash: after.asarHash, artifacts };
await writeFile(join(output, 'first-defense-provenance.json'), JSON.stringify(provenance, null, 2) + '\n');
console.log('Final distribution verified: apps/desktop/out/make/first-defense-provenance.json');
