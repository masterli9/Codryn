// No pipe stdio: this descendant inherits the launcher's token, Job and environment.
import { spawnSync } from 'node:child_process';
import { openSync, closeSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const output = openSync('named-pipe-native.log','w');
try {
  const child = spawnSync(resolve('../runtime/named-pipe.exe'), ['sandbox'], {
    cwd:process.cwd(), env:process.env, stdio:['ignore',output,output], windowsHide:true, timeout:8000
  });
  writeFileSync('named-pipe-child.json',JSON.stringify({exitCode:child.status,
    timedOut:child.error?.code==='ETIMEDOUT', error:child.error ? 'NATIVE_START_FAILED' : null}));
} finally { closeSync(output); }
