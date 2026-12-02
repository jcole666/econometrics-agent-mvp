param(
    [switch]$RebuildSidecar,
    [switch]$ForceRebuild,
    [switch]$SkipNpmInstall
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$repoRoot = Split-Path -Parent $root
$appDir = Join-Path $root "app"
$sidecarDir = Join-Path $root "sidecar-dist\econometrics-sidecar"
$sidecarExe = Join-Path $sidecarDir "econometrics-sidecar.exe"
$sidecarWork = Join-Path $root "sidecar-build"
$packageJson = Get-Content (Join-Path $appDir "package.json") | ConvertFrom-Json
$portableExe = Join-Path $appDir "release\Econometrics-Agent-Workbench-$($packageJson.version)-portable.exe"
$rootLauncherName = [string]([char]0x5C0F) + [string]([char]0x8BA1) + ".exe"
$rootLauncher = Join-Path $repoRoot $rootLauncherName

function Run($cmd, $cmdArgs, $cwd) {
    Push-Location $cwd
    try {
        & $cmd @cmdArgs
        if ($LASTEXITCODE -ne 0) {
            throw "Command failed: $cmd $($cmdArgs -join ' ')"
        }
    }
    finally {
        Pop-Location
    }
}

function Resolve-SystemPython {
    $candidates = @()
    if ($env:WORKBENCH_PYTHON) { $candidates += $env:WORKBENCH_PYTHON }
    $candidates += @(
        "py",
        "python",
        "python3"
    )
    foreach ($candidate in $candidates) {
        if ($candidate -eq "py") {
            try {
                $ver = & py -3.11 -c "import sys; print(sys.executable)" 2>$null
                if ($LASTEXITCODE -eq 0 -and $ver) { return $ver.Trim() }
            } catch {}
            try {
                $ver = & py -3 -c "import sys; print(sys.executable)" 2>$null
                if ($LASTEXITCODE -eq 0 -and $ver) { return $ver.Trim() }
            } catch {}
            continue
        }
        try {
            $cmd = Get-Command $candidate -ErrorAction SilentlyContinue
            if (-not $cmd) { continue }
            $resolved = $cmd.Source
            & $resolved -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)"
            if ($LASTEXITCODE -eq 0) { return $resolved }
        } catch {}
    }
    throw "Python 3.10+ not found on PATH. Install Python or set WORKBENCH_PYTHON."
}

function Ensure-Venv {
    $venvCandidates = @(
        (Join-Path $repoRoot ".venv\Scripts\python.exe"),
        (Join-Path $root ".venv\Scripts\python.exe")
    )
    foreach ($candidate in $venvCandidates) {
        if (Test-Path -LiteralPath $candidate) {
            return $candidate
        }
    }

    $systemPython = Resolve-SystemPython
    $venvPath = Join-Path $repoRoot ".venv"
    Write-Host "Creating venv: $venvPath"
    & $systemPython -m venv $venvPath
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to create venv at $venvPath"
    }
    $python = Join-Path $venvPath "Scripts\python.exe"
    if (-not (Test-Path -LiteralPath $python)) {
        throw "venv python missing: $python"
    }
    Write-Host "Installing sidecar requirements + pyinstaller..."
    & $python -m pip install --upgrade pip
    & $python -m pip install -r (Join-Path $root "sidecar\requirements.txt") "pyinstaller>=6.0"
    if ($LASTEXITCODE -ne 0) {
        throw "pip install failed for sidecar packaging deps"
    }
    return $python
}

if (-not $env:ELECTRON_BUILDER_BINARIES_MIRROR) {
    $env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
}

$null = Ensure-Venv

if ($RebuildSidecar -and (Test-Path -LiteralPath $sidecarDir)) {
    if (-not $ForceRebuild) {
        throw "sidecar-dist\econometrics-sidecar already exists. Pass -ForceRebuild to delete and rebuild, or move it aside."
    }
    Write-Host "Force rebuilding sidecar: removing $sidecarDir and $sidecarWork"
    Remove-Item -LiteralPath $sidecarDir -Recurse -Force
    if (Test-Path -LiteralPath $sidecarWork) {
        Remove-Item -LiteralPath $sidecarWork -Recurse -Force
    }
}

if ($RebuildSidecar -or -not (Test-Path -LiteralPath $sidecarExe)) {
    Run "powershell.exe" @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $root "scripts\build-sidecar.ps1")) $root
}
else {
    Write-Host "Using sidecar:"
    Write-Host $sidecarExe
}

if (-not (Test-Path -LiteralPath $sidecarExe)) {
    throw "Sidecar executable was not found: $sidecarExe"
}

if (-not $SkipNpmInstall -and -not (Test-Path -LiteralPath (Join-Path $appDir "node_modules"))) {
    $lock = Join-Path $appDir "package-lock.json"
    if (Test-Path -LiteralPath $lock) {
        try {
            Run "npm.cmd" @("ci") $appDir
        }
        catch {
            Write-Host "npm ci failed; falling back to npm install"
            Run "npm.cmd" @("install") $appDir
        }
    }
    else {
        Run "npm.cmd" @("install") $appDir
    }
}

Run "npm.cmd" @("run", "package:win") $appDir

if (-not (Test-Path -LiteralPath $portableExe)) {
    throw "Portable executable was not found: $portableExe"
}

Copy-Item -LiteralPath $portableExe -Destination $rootLauncher -Force

Write-Host "Built portable app:"
Write-Host $portableExe
Write-Host "Root launcher:"
Write-Host $rootLauncher
