type AclPhase = 'ACL_APPLY' | 'ACL_VERIFY';

function reason(phase: AclPhase, error: unknown): string {
  if (!error || typeof error !== 'object') return 'UNKNOWN';
  const code: unknown = Reflect.get(error, 'code');
  // Never copy stdout/stderr or the command. execFile can also kill a child
  // when its output limit fires; distinguish that from the fixed timeout.
  if (code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return 'OUTPUT_LIMIT';
  if (Reflect.get(error, 'killed') === true) return 'TIMEOUT';
  if (code === 'ENOENT' || code === 'EACCES' || code === 'EPERM') return 'SPAWN_FAILED';
  if (phase === 'ACL_VERIFY') {
    if (code === 2) return 'OWNER';
    if (code === 3) return 'FOREIGN_ALLOW';
    if (code === 4) return 'INHERITANCE';
  }
  return typeof code === 'number' ? 'PROCESS_FAILED' : 'UNKNOWN';
}

/** Safe diagnostic code; deliberately does not retain the child process error. */
export class SecretFileFailure extends Error {
  constructor(phase: AclPhase, error: unknown) {
    super(`R3_SECRET_UNAVAILABLE:${phase}:${reason(phase, error)}`);
  }
}
