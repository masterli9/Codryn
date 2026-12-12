import { realpath } from 'node:fs/promises';
import { isAbsolute, resolve, win32 } from 'node:path';

const hasGitProgramName = (path: string) => /^git(?:\.exe|\.com|\.cmd|\.bat)?[. ]*$/iu.test(win32.basename(path.trim()));

export async function isDirectGitInvocation(executable: string, cwd: string): Promise<boolean> {
  const proposed = executable.trim();
  if (hasGitProgramName(proposed)) return true;
  const candidate = isAbsolute(proposed) ? proposed : resolve(cwd, proposed);
  const canonical = await realpath(candidate).catch(() => undefined);
  return canonical !== undefined && hasGitProgramName(canonical);
}
