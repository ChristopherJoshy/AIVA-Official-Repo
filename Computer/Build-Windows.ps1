param(
    [string]$Python = 'python',
    [string]$PlannerPython = '',
    [string]$Flutter = 'flutter',
    [string]$LlvmBin = '',
    [string]$Inno = 'ISCC.exe',
    [switch]$SkipAgent,
    [switch]$SkipInstaller
)

$ErrorActionPreference = 'Stop'
function Invoke-Build([string]$Program, [string[]]$Options) {
    & $Program @Options
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with $LASTEXITCODE" }
}

$out = Join-Path $PSScriptRoot 'dist\AIVA'
$ui = Join-Path $PSScriptRoot 'windows_app'
$clang = 'clang++.exe'
$windres = 'windres.exe'
if ($LlvmBin) {
    $clang = Join-Path $LlvmBin $clang
    $windres = Join-Path $LlvmBin $windres
}
Push-Location $PSScriptRoot
try {
    if (-not $SkipAgent) {
        if (-not $PlannerPython) { $PlannerPython = $Python }
        Invoke-Build $PlannerPython @('-c', 'import scipy.optimize, win32crypt, tzlocal, tzdata')
        Invoke-Build $PlannerPython @('-m', 'PyInstaller', '--noconfirm', '--log-level', 'WARN', '--name', 'AivaPlanner',
            '--onedir', '--paths', $PSScriptRoot, '--collect-data', 'tzdata', '--distpath', $out, '--specpath', 'build',
            'aiva_control\planner\worker.py')
        Invoke-Build $Python @('-m', 'PyInstaller', '--noconfirm', '--log-level', 'WARN', '--name', 'AivaAgent',
            '--onedir', '--paths', $PSScriptRoot, '--collect-all', 'zeroconf', '--collect-submodules', 'uvicorn',
            '--add-data', "$PSScriptRoot\aiva_control\web;aiva_control/web", '--distpath', $out, '--specpath', 'build',
            'aiva_control\windows_agent.py')
    }
    if (-not (Test-Path "$out\AivaAgent\AivaAgent.exe")) { throw 'Build the Windows agent first.' }
    if (-not (Test-Path "$out\AivaPlanner\AivaPlanner.exe")) { throw 'Build the Windows planner first.' }
    Set-Location $ui
    Invoke-Build $Flutter @('--no-version-check', 'pub', 'get')
    Invoke-Build $Flutter @('--no-version-check', 'assemble', '--output=build', '-dTargetPlatform=windows-x64',
        '-dBuildMode=release', '-dTargetFile=lib/main.dart', '-dTreeShakeIcons=true', '-dDartObfuscation=false',
        'release_bundle_windows-x64_assets')
    $engine = 'windows\flutter\ephemeral'
    $iconScript = "from PIL import Image; Image.open('../aiva_control/web/icons/aiva-512.png').save('build/aiva.ico', sizes=[(s,s) for s in (16,24,32,48,64,128,256)])"
    Invoke-Build $Python @('-c', $iconScript)
    Invoke-Build $Python @('-c', "import zlib; from pathlib import Path; Path('build/picar.mesh').write_bytes(zlib.decompress(Path('assets/picar.mesh.zlib').read_bytes()))")
    Invoke-Build $windres @('windows/app.rc','-O','coff','-o','build/app.o')
    Invoke-Build $clang @('-std=c++17', '-O2', '-static', '-municode', '-mwindows', '-I', $engine, 'windows/runner.cpp',
        'windows/picar.cpp', 'build/app.o', "$engine\flutter_windows.dll.lib", '-lole32', '-ld3d11', '-ld3dcompiler_47', '-o', "$out\AIVA.exe")
    New-Item -ItemType Directory -Force -Path "$out\data" | Out-Null
    Copy-Item "$engine\flutter_windows.dll" $out -Force
    Copy-Item "$engine\icudtl.dat", 'build\windows\app.so' "$out\data" -Force
    Copy-Item 'build\flutter_assets' "$out\data" -Recurse -Force
    if (-not $SkipInstaller) { Invoke-Build $Inno @('/Qp', 'windows\installer.iss') }
    Write-Host "Built $out\AIVA.exe"
} finally {
    Pop-Location
}
