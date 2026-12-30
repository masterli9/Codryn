param([Parameter(Mandatory=$true)][string]$Source,[Parameter(Mandatory=$true)][string]$Target)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path -LiteralPath $Target) { throw 'O1_ARCHIVE_ALREADY_EXISTS' }
[IO.Compression.ZipFile]::CreateFromDirectory($Source, $Target)
$o1Manifest = Get-Content -LiteralPath (Join-Path $Source 'manifest.json') -Raw | ConvertFrom-Json
$o1Archive = [IO.Compression.ZipFile]::OpenRead($Target)
try {
  if ($o1Archive.Entries.Count -ne ($o1Manifest.files.Count + 1)) { throw 'O1_ARCHIVE_COUNT' }
  $o1Files = @($o1Manifest.files) + @([pscustomobject]@{path='manifest.json';sha256=(Get-FileHash -LiteralPath (Join-Path $Source 'manifest.json') -Algorithm SHA256).Hash.ToLowerInvariant()})
  foreach ($o1File in $o1Files) {
    $o1Entries = @($o1Archive.Entries | Where-Object { $_.FullName.Replace('\','/') -ceq $o1File.path })
    if ($o1Entries.Count -ne 1) { throw 'O1_ARCHIVE_ENTRY' }
    $o1Stream = $o1Entries[0].Open(); $o1Hash = [Security.Cryptography.SHA256]::Create()
    try { $o1Actual = ([BitConverter]::ToString($o1Hash.ComputeHash($o1Stream))).Replace('-','').ToLowerInvariant() }
    finally { $o1Hash.Dispose(); $o1Stream.Dispose() }
    if ($o1Actual -cne $o1File.sha256) { throw 'O1_ARCHIVE_HASH' }
  }
} finally { $o1Archive.Dispose() }
