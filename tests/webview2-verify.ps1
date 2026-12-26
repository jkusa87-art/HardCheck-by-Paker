$ErrorActionPreference = 'Stop'
# Extract installer command without executing any real downloads or programs.
$line = @(Get-Content installer/hardcheck.nsi | Where-Object { $_ -match 'nsExec::ExecToStack.*Get-AuthenticodeSignature' })
if ($line.Count -ne 1 -or $line[0] -notmatch '-Command "(.+)"' ) { throw 'Expected one WebView2 command' }
$cmd = $Matches[1].Replace('$$','$')
if ($cmd -match 'ExecutionPolicy\s+Bypass') { throw 'Policy bypass' }
$scriptBlock = [ScriptBlock]::Create($cmd)
$env:PAKER_WV2_BOOTSTRAP = Join-Path $env:RUNNER_TEMP 'mock-webview2.exe'
$script:status = 'NotSigned'
$script:subject = 'O=Microsoft Corporation, C=US'
$script:exitCode = 0
$script:started = 0
function Invoke-WebRequest { param([switch]$UseBasicParsing, [string]$Uri, [string]$OutFile) if ($Uri -ne 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -or $OutFile -ne $env:PAKER_WV2_BOOTSTRAP) { throw 'Unexpected request' } }
function Get-AuthenticodeSignature { param([string]$LiteralPath) if ($LiteralPath -ne $env:PAKER_WV2_BOOTSTRAP) { throw 'Unexpected path' }; [pscustomobject]@{Status=$script:status;SignerCertificate=[pscustomobject]@{Subject=$script:subject}} }
function Start-Process { param([string]$FilePath,[string[]]$ArgumentList,[switch]$PassThru,[switch]$Wait) if ($FilePath -ne $env:PAKER_WV2_BOOTSTRAP -or !$PassThru -or !$Wait) { throw 'Unexpected launch' }; $script:started++; [pscustomobject]@{ExitCode=$script:exitCode} }
function Expect-Rejected([string]$why, [int]$launches) {
  $failed = $false
  try { & $scriptBlock } catch { $failed = $true }
  if (!$failed -or $script:started -ne $launches) { throw "Fail closed expectation failed: $why" }
}
Expect-Rejected 'unsigned' 0
$script:status = 'Valid'; $script:subject = 'O=Other Publisher, C=US'
Expect-Rejected 'wrong publisher' 0
$script:subject = 'CN=Microsoft Corporation, O=Microsoft Corporation, C=US'
& $scriptBlock
if ($script:started -ne 1) { throw 'Trusted installer not called in mock' }
$script:exitCode = 1
Expect-Rejected 'failed installation' 2
Write-Host 'PASS: WebView2 mocked unsigned/untrusted rejection, trusted launch, failed exit handling; no download or child execution'
