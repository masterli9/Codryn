import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createR0Infrastructure } from '../src/create-r0-infrastructure.js';
import { LocalGitProbe } from '../src/git/local-git-probe.js';
import { WindowsProcessRunner } from '../src/process/windows-process-runner.js';

const cases = [
  { name: 'forwards explicit isolated Git configuration', noSystem: '1', global: 'NUL' },
  { name: 'preserves default Git configuration when flags are absent', noSystem: undefined, global: undefined },
  { name: 'forwards a global configuration path independently', noSystem: undefined, global: 'C:\\owned fixture\\git.config' },
  { name: 'forwards the system configuration flag independently', noSystem: '0', global: undefined }
];

describe('R0 child environment', () => {
  it.each(cases)('$name', async ({ noSystem, global }) => {
    const directory = await mkdtemp(join(tmpdir(), 'codryn-r0-child-env-'));
    let infrastructure: Awaited<ReturnType<typeof createR0Infrastructure>> | undefined;
    const run = vi.spyOn(WindowsProcessRunner.prototype, 'run').mockRejectedValue(new Error('Unexpected process execution'));
    const inspect = vi.spyOn(LocalGitProbe.prototype, 'inspect').mockRejectedValue(new Error('Unexpected Git probe'));
    try {
      vi.stubEnv('SystemRoot', 'C:/Windows');
      for (const key of ['PATH', 'TEMP', 'TMP']) vi.stubEnv(key, directory);
      vi.stubEnv('GIT_CONFIG_NOSYSTEM', noSystem);
      vi.stubEnv('GIT_CONFIG_GLOBAL', global);
      vi.stubEnv('GIT_CONFIG_COUNT', '1');
      vi.stubEnv('GIT_CONFIG_KEY_0', 'core.hooksPath');
      vi.stubEnv('GIT_CONFIG_VALUE_0', 'untrusted-parent-value');
      vi.stubEnv('GIT_CONFIG_SYSTEM', 'untrusted-parent-config');
      vi.stubEnv('CODRYN_ENV_TEST_SECRET', 'synthetic-secret');
      vi.stubEnv('GIT_TERMINAL_PROMPT', '1');
      vi.stubEnv('GCM_INTERACTIVE', 'Always');
      vi.stubEnv('USERPROFILE', join(directory, 'owned-profile'));
      infrastructure = await createR0Infrastructure({
        userDataPath: join(directory, 'data'),
        fixtureDirectory: join(directory, 'fixtures')
      });
      for (const spec of Object.values(infrastructure.profile)) {
        expect(spec.env.GIT_TERMINAL_PROMPT).toBe('0');
        expect(spec.env.GCM_INTERACTIVE).toBe('Never');
        expect(spec.env.USERPROFILE).toBe(join(directory, 'owned-profile'));
        expect(spec.env.GIT_CONFIG_NOSYSTEM).toBe(noSystem);
        expect(spec.env.GIT_CONFIG_GLOBAL).toBe(global);
        expect(Object.hasOwn(spec.env, 'GIT_CONFIG_NOSYSTEM')).toBe(noSystem !== undefined);
        expect(Object.hasOwn(spec.env, 'GIT_CONFIG_GLOBAL')).toBe(global !== undefined);
        expect(Object.keys(spec.env).sort()).toEqual([
          'GCM_INTERACTIVE', 'GIT_TERMINAL_PROMPT',
          ...['SystemRoot', 'PATH', 'TEMP', 'TMP'],
          'USERPROFILE',
          ...(noSystem === undefined ? [] : ['GIT_CONFIG_NOSYSTEM']),
          ...(global === undefined ? [] : ['GIT_CONFIG_GLOBAL'])
        ].sort());
        expect(Object.isFrozen(spec.env)).toBe(true);
      }
      expect(run).not.toHaveBeenCalled();
      expect(inspect).not.toHaveBeenCalled();
    } finally {
      infrastructure?.close();
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
      await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
  });
});
