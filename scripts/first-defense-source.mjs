import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

export const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
export const firstDefenseRequirements = Object.freeze({
  branch: 'codex/first-defense-finalization',
  baselines: Object.freeze({
    ui: '96cc68ebd19a5004f3191579c75e0a7b6a523ee5',
    r5: 'be64b5124d764a3987c75fe463117dc68623faad',
    documentation: 'e25592f9386c5712818098cc222a49270c52d4d3'
  })
});
const exec = promisify(execFile);

// Parameters support local unit fixtures; production has no environment bypass.
export async function verifyFirstDefenseSource({ cwd = repositoryRoot, requirements = firstDefenseRequirements } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('GIT_')));
  // Keep normal Git text normalization, including Windows core.autocrlf.
  // Routing overrides are removed above; fsmonitor is disabled explicitly below.
  Object.assign(env, { GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' });
  const git = async (...args) => (await exec('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args], { cwd, env, timeout: 5000, windowsHide: true, maxBuffer: 256 * 1024 })).stdout.trim();
  if (resolve(await git('rev-parse', '--show-toplevel')).toLowerCase() !== resolve(cwd).toLowerCase()) throw new Error('FIRST_DEFENSE_REPOSITORY_ROOT_REQUIRED');
  const branch = await git('branch', '--show-current');
  if (branch !== requirements.branch) throw new Error('FIRST_DEFENSE_WRONG_BRANCH: use ' + requirements.branch);
  // Compare canonical content; status can report stale CRLF index-stat changes.
  for (const extra of [[], ['--cached']]) {
    if (await git('diff', ...extra, '--no-ext-diff', '--no-textconv', '--numstat')) throw new Error('FIRST_DEFENSE_TRACKED_CHANGES: commit tracked changes before distribution');
  }
  const commit = await git('rev-parse', 'HEAD');
  for (const [label, baseline] of Object.entries(requirements.baselines)) {
    if (!/^[0-9a-f]{40}$/u.test(baseline)) throw new Error('FIRST_DEFENSE_INVALID_BASELINE');
    try { await git('merge-base', '--is-ancestor', baseline, commit); }
    catch { throw new Error('FIRST_DEFENSE_MISSING_ANCESTOR: ' + label); }
  }
  return { branch, commit, baselines: { ...requirements.baselines } };
}
