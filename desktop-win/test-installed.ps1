#Requires -Version 5.1
# Kept ASCII for Windows PowerShell 5.1 and PowerShell 7.
[CmdletBinding()]
param(
  [string]$AppRoot = $PSScriptRoot,
  [string]$ExpectedVersion,
  [ValidateSet('Any','10','11+','Server')][string]$ExpectedOS = 'Any'
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT -or ![Environment]::Is64BitProcess) {
  throw 'Run this test in 64-bit PowerShell on Windows.'
}
# Build number distinguishes Windows 11 even where ProductName says Windows 10.
$nt = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
$build = [int](Get-ItemPropertyValue -LiteralPath $nt -Name CurrentBuildNumber)
$type = Get-ItemPropertyValue -LiteralPath $nt -Name InstallationType
if ($build -lt 19045) { throw 'Windows 10 22H2 or newer required.' }
$os = if ($type -like 'Server*') { 'Server' } elseif ($type -ne 'Client') {
  throw 'Unknown Windows installation type.'
} elseif ($build -ge 22000) { '11+' } else { '10' }
if ($ExpectedOS -ne 'Any' -and $os -ne $ExpectedOS) { throw "Expected $ExpectedOS, found $os." }
$cpu = Get-ItemPropertyValue -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment' -Name PROCESSOR_ARCHITECTURE
if ($cpu -ne 'AMD64') { throw 'This test requires native Windows x64.' }
$root = (Get-Item -LiteralPath $AppRoot).FullName
$exe = Join-Path $root 'QUADRO-SIM.exe'
$runtime = Join-Path $root 'resources\quadro-runtime'
$manifest = Join-Path $root 'resources\app\package.json'
$test = Join-Path $runtime 'desktop-runtime\smoke.mjs'
if (!(Test-Path -LiteralPath $exe -PathType Leaf) -or !(Test-Path -LiteralPath $test -PathType Leaf)) {
  throw 'Use the installed QUADRO.TEAM SIM folder.'
}
$version = (Get-Content -Raw -LiteralPath $manifest | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$' -or ($ExpectedVersion -and $ExpectedVersion -ne $version)) {
  throw 'Unexpected client version.'
}
if (Get-Process -Name 'QUADRO-SIM' -ErrorAction SilentlyContinue) {
  throw 'Close QUADRO-SIM before testing.'
}
Write-Output "QUADRO $version / Windows $os / NT build $build / x64"
function Invoke-InstalledTest([string]$Stage, [string]$Arguments, [bool]$NodeMode) {
  # Restrict Node mode to a single child running a fixed script in this package.
  $info = New-Object System.Diagnostics.ProcessStartInfo
  $info.FileName = $exe
  $info.WorkingDirectory = $root
  $info.Arguments = $Arguments
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $true
  $info.RedirectStandardError = $true
  $info.RedirectStandardOutput = $true
  foreach ($key in @('NODE_OPTIONS','NODE_PATH','ELECTRON_RUN_AS_NODE','QUADRO_BF_DEBUG','QUADRO_ESC_PAIR','QUADRO_BF_HOME','QUADRO_BF_RUNTIME','QUADRO_CLIENT_DIST')) {
    $info.EnvironmentVariables.Remove($key)
  }
  if ($NodeMode) { $info.EnvironmentVariables['ELECTRON_RUN_AS_NODE'] = '1' }
  $proc = [System.Diagnostics.Process]::Start($info)
  try {
    # Never include paths, pilot data or the child's free-form output in the report.
    $null = $proc.StandardOutput.ReadToEndAsync()
    $null = $proc.StandardError.ReadToEndAsync()
    if (!$proc.WaitForExit(220000)) {
      $proc.Kill()
      throw "$Stage timeout."
    }
    if ($proc.ExitCode -ne 0) { throw "$Stage failed ($($proc.ExitCode))." }
    Write-Output "$Stage OK"
  } finally { $proc.Dispose() }
}
Invoke-InstalledTest 'Desktop' '--quadro-self-test' $false
Invoke-InstalledTest 'OFS / Betaflight SITL takeoff' ('"' + $test + '" "' + $runtime + '"') $true
Write-Output 'QUADRO installed smoke OK'
