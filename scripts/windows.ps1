param([string]$OutputDir = (Join-Path $PSScriptRoot '..\release'), [string]$SdkDir = '')
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$project=(Get-Location).Path
$OutputDir=[IO.Path]::GetFullPath($OutputDir)
$release=Join-Path $OutputDir 'Chronos-Windows'
$build=Join-Path $project '.verification\pack'
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if(!$SdkDir){
    $SdkDir=Join-Path $build 'sdk'
    if(!(Test-Path (Join-Path $SdkDir 'lib\net462\Microsoft.Web.WebView2.Core.dll'))){
        New-Item -ItemType Directory -Force $build | Out-Null
        $zip=Join-Path $build 'webview.zip'
        Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4370.26/microsoft.web.webview2.1.0.4370.26.nupkg' -OutFile $zip
        if((Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash -ne '1C0DACAC84B70109B3FD42F90C53A0BA942ABC3A87590D7A4E0CCD86E4A06CF4'){throw 'Контрольная сумма WebView2 SDK не совпала'}
        Expand-Archive -LiteralPath $zip -DestinationPath $SdkDir -Force
    }
}
$SdkDir=(Resolve-Path $SdkDir).Path
npm.cmd run build
if($LASTEXITCODE){throw 'Ошибка сборки интерфейса'}
foreach($d in @("$release\app\runtime","$release\app\server","$release\app\dist","$release\licenses",$build)){New-Item -ItemType Directory -Path $d -Force | Out-Null}
node scripts/bundle.mjs "$release\app\server"
if($LASTEXITCODE){throw 'Ошибка сборки локальной службы'}
$assetDir=Join-Path $release 'app\dist\assets'
if(Test-Path -LiteralPath $assetDir){
    $allowed=[IO.Path]::GetFullPath($assetDir)
    foreach($asset in Get-ChildItem -LiteralPath $assetDir -File){
        if($asset.DirectoryName -eq $allowed -and $asset.Name -match '^index-[A-Za-z0-9_-]+\.(js|css)$' -and !(Test-Path -LiteralPath (Join-Path 'dist\assets' $asset.Name))){Remove-Item -LiteralPath $asset.FullName}
    }
}
Copy-Item -Path dist\* -Destination "$release\app\dist" -Recurse -Force
Copy-Item -LiteralPath (Get-Command node.exe).Source -Destination "$release\app\runtime\node.exe" -Force
Copy-Item -LiteralPath "$SdkDir\lib\net462\Microsoft.Web.WebView2.WinForms.dll","$SdkDir\lib\net462\Microsoft.Web.WebView2.Core.dll","$SdkDir\build\native\x64\WebView2Loader.dll" -Destination $release -Force
Copy-Item -Path licenses\* -Destination "$release\licenses" -Force
Copy-Item -LiteralPath "$SdkDir\LICENSE.txt" -Destination "$release\licenses\WebView2.txt" -Force
Copy-Item -LiteralPath "$SdkDir\NOTICE.txt" -Destination "$release\licenses\WebView2-NOTICE.txt" -Force
Copy-Item -LiteralPath 'README.md','ROADMAP.md','GAME_DESIGN.md','ARCHITECTURE.md','TEST_REPORT.md','CHANGELOG.md','DEV_HANDOFF.md','COMMERCIAL_READINESS.md','CALIBRATION.md' -Destination $release -Force
$source=Join-Path $release 'licenses\atlas-source'
foreach($folder in @('data','scripts')){New-Item -ItemType Directory -Force -Path (Join-Path $source $folder) | Out-Null}
Copy-Item -LiteralPath data/world_1400.geojson,data/world_1700.geojson,data/rivers.geojson,data/scenario.json,data/scenario-1705.json -Destination (Join-Path $source 'data') -Force
Copy-Item -LiteralPath scripts/atlas.mjs -Destination (Join-Path $source 'scripts') -Force
Copy-Item -LiteralPath package.json,package-lock.json -Destination $source -Force
$lib="$SdkDir\lib\net462"
& $compiler /nologo /utf8output /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32manifest:native\app.manifest /win32icon:native\chronos.ico "/out:$release\Chronos.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Web.Extensions.dll "/r:$lib\Microsoft.Web.WebView2.Core.dll" "/r:$lib\Microsoft.Web.WebView2.WinForms.dll" native\Chronos.cs
if($LASTEXITCODE){throw 'Ошибка сборки окна'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=Join-Path $build ('portable-'+[Guid]::NewGuid().ToString('N')+'.zip')
[IO.Compression.ZipFile]::CreateFromDirectory($release,$archive,[IO.Compression.CompressionLevel]::Optimal,$false)
try{
    & $compiler /nologo /utf8output /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32manifest:native\app.manifest /win32icon:native\chronos.ico "/out:$OutputDir\Chronos-Setup.exe" "/resource:$archive,Chronos.zip" /r:System.Windows.Forms.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:Microsoft.CSharp.dll native\Install.cs
    if($LASTEXITCODE){throw 'Ошибка сборки установщика'}
}finally{Remove-Item -LiteralPath $archive}
Get-Item "$release\Chronos.exe","$OutputDir\Chronos-Setup.exe" | Select-Object FullName,Length

