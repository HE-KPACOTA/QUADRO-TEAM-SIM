# PowerShell 7. Build as an unprivileged user on Windows 11 / Windows Server 2025 x64.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (!$IsWindows -or [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') { throw 'Windows x64 required' }
Set-Location (Split-Path $PSScriptRoot -Parent)
function Invoke-Checked([string]$Program,[string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Program failed ($LASTEXITCODE)" }
}
$version = (Get-Content -Raw 'desktop-mac/app/package.json' | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Incorrect release version' }
$iscc = Join-Path "${env:ProgramFiles(x86)}" 'Inno Setup 6\ISCC.exe'
if (!(Test-Path $iscc)) { $iscc = (Get-Command ISCC.exe -ErrorAction Stop).Source }
$release = Join-Path $PWD 'desktop-win/release'
New-Item -ItemType Directory -Path $release -Force | Out-Null
$tree = Join-Path ([System.IO.Path]::GetTempPath()) ('stage-' + [guid]::NewGuid().ToString('N'))
$dir = Join-Path $tree 'QUADRO.TEAM SIM'
$resources = Join-Path $dir 'resources'
$native = Join-Path $resources 'quadro-runtime'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
function Sign-File([string]$Path) {
  if ($env:QUADRO_WIN_THUMBPRINT) {
    $cert = Get-Item ("Cert:\CurrentUser\My\" + $env:QUADRO_WIN_THUMBPRINT)
    $result = Set-AuthenticodeSignature -FilePath $Path -Certificate $cert -HashAlgorithm SHA256 -TimestampServer 'http://timestamp.digicert.com'
    if ($result.Status -ne 'Valid') {throw "Invalid signature on $Path"}
  }
}
try {
  Invoke-Checked node @('desktop-mac/node_modules/electron/install.js')
  Copy-Item -Path 'desktop-mac/node_modules/electron/dist/*' -Destination $dir -Recurse
  $exe = Join-Path $dir 'QUADRO-SIM.exe'
  Rename-Item -LiteralPath (Join-Path $dir 'electron.exe') -NewName 'QUADRO-SIM.exe'
  Remove-Item -LiteralPath (Join-Path $resources 'default_app.asar') -ErrorAction SilentlyContinue
  Copy-Item -LiteralPath 'desktop-mac/app' -Destination (Join-Path $resources 'app') -Recurse
  Invoke-Checked node @('desktop-runtime/branding.cjs',$resources)
  Invoke-Checked node @('desktop-runtime/stage.mjs',$native)
  Copy-Item -LiteralPath 'desktop-runtime/smoke.mjs' -Destination (Join-Path $native 'desktop-runtime/smoke.mjs')
  Copy-Item -LiteralPath 'desktop-win/test-installed.ps1' -Destination $dir
  Invoke-Checked node @('desktop-win/check-runtime.mjs',$dir)
  if ($env:QUADRO_WIN_THUMBPRINT) {
    Sign-File $exe
    Get-ChildItem (Join-Path $native 'native/bin') -Filter '*.exe' | ForEach-Object {Sign-File $_.FullName}
    $env:QUADRO_BF_RUNTIME=Join-Path $native 'native'
    try { Invoke-Checked node @('tools/betaflight/setup.mjs','--seal') }
    finally { Remove-Item Env:QUADRO_BF_RUNTIME }
  }
  Invoke-Checked node @('desktop-runtime/smoke.mjs',$native)
  $check = Start-Process -FilePath $exe -ArgumentList '--quadro-self-test' -PassThru
  if (!$check.WaitForExit(120000)) { $check.Kill($true); throw 'Electron smoke timeout' }
  if ($check.ExitCode -ne 0) {throw "Electron failed ($($check.ExitCode))" }
  Invoke-Checked $iscc @('/Qp',"/DQuadroRoot=$dir","/DQuadroVersion=$version","/O$tree",(Join-Path $PSScriptRoot 'setup.iss'))
  $name='QUADRO-SIM-Setup-x64.exe'
  $file=Join-Path $tree $name
  Sign-File $file
  if ($env:GITHUB_ACTIONS -eq 'true' -and $env:RUNNER_ENVIRONMENT -eq 'github-hosted') {
    # Install only on a disposable hosted runner. Never replace a pilot's installation.
    $testInstall = Join-Path $tree 'Installed App'
    $setupArgs = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /NOICONS /DIR="' + $testInstall + '"'
    $installer = Start-Process -FilePath $file -ArgumentList $setupArgs -PassThru
    if (!$installer.WaitForExit(180000)) { $installer.Kill($true); throw 'Setup timeout' }
    if ($installer.ExitCode -ne 0) {throw "Setup failed ($($installer.ExitCode))"}
    $installedRoot = Join-Path $testInstall 'resources/quadro-runtime'
    Invoke-Checked node @('desktop-runtime/smoke.mjs',$installedRoot)
    # Server 2025 is an additional integration test, never evidence of Windows 10/11.
    & (Join-Path $testInstall 'test-installed.ps1') -ExpectedVersion $version -ExpectedOS Server
    $uninstaller = Start-Process -FilePath (Join-Path $testInstall 'unins000.exe') -ArgumentList '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART' -PassThru -Wait
    if ($uninstaller.ExitCode -ne 0) {throw 'Test removal failed'}
  }
  $dest=Join-Path $release $name
  if (Test-Path $dest) {Move-Item $dest ($dest+'.'+[guid]::NewGuid().ToString('N')+'.bak')}
  Move-Item $file $dest
  $digest=(Get-FileHash $dest -Algorithm SHA256).Hash.ToLowerInvariant()
  [System.IO.File]::WriteAllText(($dest+'.sha256'),"$digest  $name"+[char]10)
  Write-Host "Built $dest"
} finally {
  if (Test-Path -LiteralPath $tree) {Remove-Item -LiteralPath $tree -Recurse -Force}
}
