import { execFileSync } from 'node:child_process';
import { join, win32 } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WindowsFixedVolumeProbe } from '../src/git/windows-fixed-volume-probe.js';

const sequenceScript = `$n=0; while (($line=[Console]::In.ReadLine()) -ne $null) {
  $n++; $id=$line.Split('|')[0]; $result=if($n -eq 1){'1'}else{'0'};
  [Console]::Out.WriteLine($id+'|'+$result); [Console]::Out.Flush()
}`;

describe.skipIf(process.platform !== 'win32')('live fixed-volume probe', () => {
  it('uses a fresh result for every request and handles concurrent callers', async () => {
    const probe = new WindowsFixedVolumeProbe({ script: sequenceScript });
    try {
      expect(await Promise.all([probe.isFixed('C:\\'), probe.isFixed('C:\\')])).toEqual([true, false]);
      expect(await probe.isFixed('C:\\not-a-root')).toBe(false);
    } finally { probe.close(); }
  }, 30_000);

  it.each([
    ['malformed output', "[Console]::Out.WriteLine('wrong'); [Console]::Out.Flush(); Start-Sleep -Seconds 10"],
    ['worker exit', 'exit 1'],
    ['timeout', 'Start-Sleep -Seconds 10']
  ])('fails closed for %s and all waiting callers', async (_label, script) => {
    const probe = new WindowsFixedVolumeProbe({ script, timeoutMs: 2_500 });
    try { expect(await Promise.all([probe.isFixed('C:\\'), probe.isFixed('C:\\')])).toEqual([false, false]); }
    finally { probe.close(); }
  }, 30_000);

  it('matches the Windows drive-type API for the system drive and an unused drive letter', async () => {
    const system = process.env.SystemRoot ?? process.env.WINDIR;
    if (!system) throw new Error('test_system_root_missing');
    const root = win32.parse(system).root;
    const other = root.toUpperCase() === 'Z:\\' ? 'Y:\\' : 'Z:\\';
    const source = '[System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet=System.Runtime.InteropServices.CharSet.Unicode)] public static extern uint GetDriveType(string root);';
    const command = `Add-Type -Namespace CodrynTest -Name DriveProbe -MemberDefinition '${source}'; [CodrynTest.DriveProbe]::GetDriveType('${root}'); [CodrynTest.DriveProbe]::GetDriveType('${other}')`;
    const shell = join(system, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const expected = execFileSync(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command],
      { encoding: 'utf8', windowsHide: true, timeout: 15_000 }).trim().split(/\s+/u).map(value => value === '3');
    const probe = new WindowsFixedVolumeProbe();
    try { expect(await Promise.all([probe.isFixed(root), probe.isFixed(other)])).toEqual(expected); }
    finally { probe.close(); }
  }, 30_000);
});
