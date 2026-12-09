$ErrorActionPreference = 'Stop'
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319'
$compiler = Join-Path $framework 'csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
    throw 'The .NET Framework 4.x C# compiler was not found.'
}

$output = Join-Path $PSScriptRoot 'TruckKitModScanner.exe'
$icon = Join-Path $PSScriptRoot 'scanner.ico'
$source = Join-Path $PSScriptRoot 'TruckKitModScanner.cs'
& $compiler /nologo /target:winexe /codepage:65001 "/out:$output" "/win32icon:$icon" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll $source
if ($LASTEXITCODE -ne 0) { throw "Compilation failed ($LASTEXITCODE)." }
Write-Host "Built $output"
