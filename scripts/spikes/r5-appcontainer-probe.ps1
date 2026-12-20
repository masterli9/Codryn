param([Parameter(Mandatory=$true)][string]$Root,
    [ValidateSet('deny-carveout','grant-only','grant-inherited')][string]$Policy='deny-carveout')
$ErrorActionPreference = 'Stop'
$sandboxRoot = [IO.Path]::GetFullPath($Root).TrimEnd('\')
$temporaryRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
if ([IO.Directory]::GetParent($sandboxRoot).FullName -ne $temporaryRoot -or
    [IO.Path]::GetFileName($sandboxRoot) -notmatch '^codryn-r5-appcontainer-[a-zA-Z0-9]+$' -or
    ((Get-Item -LiteralPath $sandboxRoot).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'R5_PROBE_BOUNDARY'
}
$profileName = 'Codryn.R5.Probe.' + [Guid]::NewGuid().ToString('N')
Set-Content -LiteralPath (Join-Path $sandboxRoot 'profile-name.txt') -Value $profileName -Encoding Ascii
$profileCreated = $false
$profileDeleted = $false
$phase = 'compile'
$launch = $null
$nativeCode = $null
$errorKind = $null
$errorHresult = $null
try {
    Add-Type -Path (Join-Path $PSScriptRoot 'r5-appcontainer-probe.cs')
    $phase = 'profile'
    $sandboxSid = [R5AppContainerProbe]::Create($profileName)
    $profileCreated = $true
    $phase = 'fixture-acl'
    $icacls = Join-Path $env:SystemRoot 'System32\icacls.exe'
    & $icacls $sandboxRoot /grant "*${sandboxSid}:(RX)" /Q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
    & $icacls (Join-Path $sandboxRoot 'runtime') /grant "*${sandboxSid}:(OI)(CI)RX" /T /Q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
    $project = Join-Path $sandboxRoot 'project'
    if ($Policy -eq 'deny-carveout') {
        & $icacls $project /grant "*${sandboxSid}:(OI)(CI)M" /T /Q | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
        & $icacls (Join-Path $project '.git') /deny "*${sandboxSid}:(OI)(CI)(W,D,DC,WDAC,WO)" /T /Q | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
    } elseif ($Policy -eq 'grant-only') {
        # Grant-gated alternative. The root can create children, but cannot
        # delete an existing child via DELETE_CHILD. No writable grant reaches
        # Git. This is a fixed synthetic layout, not a production traversal.
        & $icacls $project /grant "*${sandboxSid}:(OI)(CI)RX" /T /Q | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
        & $icacls $project /grant "*${sandboxSid}:(WD,AD)" /Q | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
        foreach ($file in [IO.Directory]::GetFiles($project)) {
            & $icacls $file /grant "*${sandboxSid}:M" /Q | Out-Null
            if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
        }
        & $icacls (Join-Path $project 'temp') /grant "*${sandboxSid}:(OI)(CI)M" /T /Q | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
    } else {
        # Stop writable inheritance at Git BEFORE creating an inheritable
        # working-tree grant. Copy existing user entries, preserve their access.
        # This branch is confined to this synthetic repository.
        & $icacls (Join-Path $project '.git') /inheritance:d /T /Q | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
        & $icacls $project /grant "*${sandboxSid}:(OI)(CI)M" /Q | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
        & $icacls (Join-Path $project '.git') /grant "*${sandboxSid}:(OI)(CI)RX" /T /Q | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'R5_PROBE_ACL' }
    }
    # Only the disposable project receives ACLs. Installed tools and user data
    # retain their original security descriptors.
    Set-Content -LiteralPath (Join-Path $project 'probe-sid.txt') -Value $sandboxSid -Encoding Ascii
    $environment = New-Object 'System.Collections.Generic.Dictionary[string,string]'
    $environment['SystemRoot'] = $env:SystemRoot
    $environment['WINDIR'] = $env:SystemRoot
    $environment['PATH'] = (Join-Path $sandboxRoot 'runtime') + ';' + (Join-Path $env:SystemRoot 'System32')
    $environment['TEMP'] = Join-Path $project 'temp'
    $environment['TMP'] = Join-Path $project 'temp'
    $environment['HOME'] = Join-Path $project 'temp'
    $environment['USERPROFILE'] = Join-Path $project 'temp'
    $environment['APPDATA'] = Join-Path $project 'temp'
    $environment['LOCALAPPDATA'] = Join-Path $project 'temp'
    $environment['NODE_OPTIONS'] = '--preserve-symlinks --preserve-symlinks-main'
    $environment['GIT_CONFIG_NOSYSTEM'] = '1'
    $environment['GIT_TERMINAL_PROMPT'] = '0'
    $environment['GIT_OPTIONAL_LOCKS'] = '0'
    $phase = 'launch'
    $launch = [R5AppContainerProbe]::Run($profileName,(Join-Path $sandboxRoot 'runtime\node.exe'),
        [string[]]@((Join-Path $project 'probe.mjs')),$project,$environment,45000)
    $phase = 'finished'
} catch {
    $exception = $_.Exception
    while ($exception.InnerException) { $exception = $exception.InnerException }
    $errorKind = $exception.GetType().Name
    $errorHresult = $exception.HResult
    if ($exception -is [ComponentModel.Win32Exception]) { $nativeCode = $exception.NativeErrorCode }
} finally {
    if ($profileCreated) { $profileDeleted = [R5AppContainerProbe]::Delete($profileName) }
}
@{schemaVersion=1;phase=$phase;nativeCode=$nativeCode;errorKind=$errorKind;errorHresult=$errorHresult;launch=$launch;profileCreated=$profileCreated;profileDeleted=$profileDeleted} | ConvertTo-Json -Depth 4 -Compress
