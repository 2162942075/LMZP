$ErrorActionPreference = 'Stop'
$vcvarsall = "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat"
cmd /c "`"$vcvarsall`" x64 && set" | ForEach-Object {
    if ($_ -match '^([^=]+)=(.*)$') { Set-Item -Path "env:$($matches[1])" -Value $matches[2] }
}
$env:VCPKG_ROOT = "$env:USERPROFILE\vcpkg"
$ninjaDir = "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\Common7\IDE\CommonExtensions\Microsoft\CMake\Ninja"
$env:PATH = "$ninjaDir;$env:PATH"

Push-Location "$PSScriptRoot\..\sdk\core-cpp"
try {
    cmake --build --preset ci
    if ($LASTEXITCODE -ne 0) { throw "build failed" }
    ctest --preset ci --output-on-failure
    if ($LASTEXITCODE -ne 0) { throw "tests failed" }
} finally {
    Pop-Location
}
