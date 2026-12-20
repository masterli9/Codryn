# Development verification only. No persistent power-plan or display changes.
# https://learn.microsoft.com/windows/win32/api/winbase/nf-winbase-setthreadexecutionstate
param(
    [Parameter(Mandatory=$true)][string]$Executable,
    [string[]]$Arguments=@()
)
$ErrorActionPreference='Stop'
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'R5_AWAKE_WINDOWS_REQUIRED' }
$resolvedExecutable=(Resolve-Path -LiteralPath $Executable).ProviderPath
if (!(Test-Path -LiteralPath $resolvedExecutable -PathType Leaf)) { throw 'R5_AWAKE_EXECUTABLE_REQUIRED' }
Add-Type -Namespace CodrynVerification -Name Power -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("kernel32.dll")]
public static extern uint SetThreadExecutionState(uint flags);
'@
[Threading.Thread]::BeginThreadAffinity()
try {
    # ES_CONTINUOUS | ES_SYSTEM_REQUIRED. No display or away-mode request.
    $previous=[CodrynVerification.Power]::SetThreadExecutionState(2147483649)
    if ($previous -eq 0) { throw 'R5_AWAKE_REQUEST_FAILED' }
    try {
        & $resolvedExecutable @Arguments
        $commandExitCode=$LASTEXITCODE
    } finally {
        $restored=[CodrynVerification.Power]::SetThreadExecutionState($previous)
        if ($restored -eq 0) { throw 'R5_AWAKE_RESTORE_FAILED' }
    }
    if ($commandExitCode -ne 0) { throw "R5_AWAKE_CHILD_EXIT_$commandExitCode" }
} finally {
    [Threading.Thread]::EndThreadAffinity()
}
