import { expect, it } from 'vitest';
import { SecretFileFailure } from '../src/secrets/secret-file-failure.js';

it.each([
  ['ACL_VERIFY', { killed: true, signal: 'SIGTERM', code: null }, 'TIMEOUT'],
  ['ACL_VERIFY', { killed: true, code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' }, 'OUTPUT_LIMIT'],
  ['ACL_VERIFY', { code: 2 }, 'OWNER'],
  ['ACL_VERIFY', { code: 3 }, 'FOREIGN_ALLOW'],
  ['ACL_VERIFY', { code: 4 }, 'INHERITANCE'],
  ['ACL_APPLY', { code: 3 }, 'PROCESS_FAILED'],
  ['ACL_VERIFY', { code: 'ENOENT' }, 'SPAWN_FAILED'],
  ['ACL_VERIFY', { code: 'EACCES' }, 'SPAWN_FAILED'],
  ['ACL_VERIFY', { code: 1 }, 'PROCESS_FAILED'],
  ['ACL_VERIFY', { code: 'private-error-marker' }, 'UNKNOWN'],
  ['ACL_VERIFY', null, 'UNKNOWN']
] as const)('reports only an allowlisted reason for %s (%j)', (phase, error, reason) => {
  const failure = new SecretFileFailure(phase, error);
  expect(failure.message).toBe(`R3_SECRET_UNAVAILABLE:${phase}:${reason}`);
});

it('does not retain process output, paths, account identity or arbitrary error fields', () => {
  const error = Object.assign(new Error('private-error-marker'), {
    code: 3, stdout: 'private-output-marker', stderr: 'private-stderr-marker',
    path: 'private-path-marker', command: 'private-command-marker'
  });
  const failure = new SecretFileFailure('ACL_VERIFY', error);
  expect(failure.message).toBe('R3_SECRET_UNAVAILABLE:ACL_VERIFY:FOREIGN_ALLOW');
  expect(failure.cause).toBeUndefined();
  expect(JSON.stringify(failure)).not.toContain('private-');
  expect(failure.stack).not.toContain('private-error-marker');
});
