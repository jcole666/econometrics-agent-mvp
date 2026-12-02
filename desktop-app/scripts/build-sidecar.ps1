$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$repoRoot = Split-Path -Parent $root
$spec = Join-Path $root "packaging\econometrics-sidecar.spec"
$dist = Join-Path $root "sidecar-dist"
$work = Join-Path $root "sidecar-build"
$target = Join-Path $dist "econometrics-sidecar"

function Run($cmd, $cmdArgs) {
    & $cmd @cmdArgs
    if ($LASTEXITCODE -ne 0) {
        throw "Command failed: $cmd $cmdArgs"
    }
}

function PythonVersion($python) {
    $version = & $python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
    if ($LASTEXITCODE -ne 0) {
        return $null
    }
    return [version]$version
}

function Resolve-SystemPython {
    if ($env:WORKBENCH_PYTHON -and (Test-Path -LiteralPath $env:WORKBENCH_PYTHON)) {
        $version = PythonVersion $env:WORKBENCH_PYTHON
        if ($version -and $version -ge [version]"3.10") {
            return $env:WORKBENCH_PYTHON
        }
    }
    foreach ($launcher in @("py", "python", "python3")) {
        if ($launcher -eq "py") {
            try {
                $exe = & py -3.11 -c "import sys; print(sys.executable)" 2>$null
                if ($LASTEXITCODE -eq 0 -and $exe) { return $exe.Trim() }
            } catch {}
            try {
                $exe = & py -3 -c "import sys; print(sys.executable)" 2>$null
                if ($LASTEXITCODE -eq 0 -and $exe) { return $exe.Trim() }
            } catch {}
            continue
        }
        $cmd = Get-Command $launcher -ErrorAction SilentlyContinue
        if (-not $cmd) { continue }
        $version = PythonVersion $cmd.Source
        if ($version -and $version -ge [version]"3.10") {
            return $cmd.Source
        }
    }
    throw "Python 3.10+ not found. Install Python or set WORKBENCH_PYTHON."
}

function PickPython {
    $candidates = @()
    if ($env:WORKBENCH_PYTHON) {
        $candidates += $env:WORKBENCH_PYTHON
    }
    $candidates += Join-Path $repoRoot ".venv\Scripts\python.exe"
    $candidates += Join-Path $root ".venv\Scripts\python.exe"

    foreach ($candidate in $candidates) {
        if (-not (Test-Path -LiteralPath $candidate)) {
            continue
        }
        $version = PythonVersion $candidate
        if ($version -and $version -ge [version]"3.10") {
            return $candidate
        }
    }

    $systemPython = Resolve-SystemPython
    $venvPath = Join-Path $repoRoot ".venv"
    Write-Host "Creating venv for sidecar build: $venvPath"
    & $systemPython -m venv $venvPath
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to create venv at $venvPath"
    }
    $python = Join-Path $venvPath "Scripts\python.exe"
    if (-not (Test-Path -LiteralPath $python)) {
        throw "venv python missing: $python"
    }
    return $python
}

if (Test-Path -LiteralPath $target) {
    throw "sidecar-dist\econometrics-sidecar already exists. Move it aside, or from package-windows.ps1 use -RebuildSidecar -ForceRebuild."
}

$python = PickPython

Run $python @("-m", "pip", "install", "-r", (Join-Path $root "sidecar\requirements.txt"), "pyinstaller>=6.0")
Run $python @("-m", "PyInstaller", $spec, "--distpath", $dist, "--workpath", $work)

Write-Host "Built sidecar:"
Write-Host (Join-Path $target "econometrics-sidecar.exe")
