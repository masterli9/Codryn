[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)] [string]$JobPath,
  [string]$CommandJson
)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -Path $JobPath
  if (!$CommandJson) { $CommandJson = [R4GitMutationJob]::ReadRequest() }
  $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($CommandJson))
  $request = $json | ConvertFrom-Json
  if ($request.mode -eq 'identity' -or $request.mode -eq 'inspect') {
    $result = [R4GitMutationJob]::Inspect([int]$request.pid, [string]$request.creationFileTime, [string]$request.mode)
    [Console]::Out.WriteLine(($result | ConvertTo-Json -Compress -Depth 3))
    [Console]::Out.Flush()
    exit 0
  }
  $envMap = [System.Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($property in $request.environment.PSObject.Properties) { $envMap[[string]$property.Name] = [string]$property.Value }
  if ($request.mode -eq 'test-probe') {
    [R4GitMutationJob]::RunControlledProbe([string]$request.executable,[string]$request.proof.sha256,[string[]]$request.args,[string]$request.cwd,$envMap,[string]$request.stdin,[int]$request.timeoutMs,[int]$request.maxOutputBytes)
  } else {
    [R4GitMutationJob]::RunMutation([string]$request.executable,[string]$request.proof.sha256,[string[]]$request.args,[string]$request.cwd,$envMap,[string]$request.index,[string]$request.stdin,[int]$request.timeoutMs,[int]$request.maxOutputBytes)
  }
} catch {
  $safeNotStarted = $false
  if ($null -eq $request) { $safeNotStarted = $true }
  else { try { $safeNotStarted = -not [R4GitMutationJob]::ProcessCreated } catch { $safeNotStarted = $true } }
  $cause = $_.Exception.InnerException
  if ($null -eq $cause) { $cause = $_.Exception }
  $safeType = ($_.Exception.GetType().Name + '_' + $cause.GetType().Name)
  if ($cause -is [System.ComponentModel.Win32Exception]) { $safeType += '_' + $cause.NativeErrorCode }
  try { $safeType += '_' + [R4GitMutationJob]::LastStage } catch { }
  $safeType = $safeType -replace '[^A-Za-z0-9_]', ''
  [Console]::Out.WriteLine('{"type":"error","code":"worker_failed_' + $safeType + '","safeNotStarted":' + ($safeNotStarted.ToString().ToLowerInvariant()) + '}')
  [Console]::Out.Flush()
  exit 1
}
