$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$assetWorkspace = Split-Path -Parent $PSScriptRoot
$toolFolder = Join-Path $assetWorkspace 'artifacts/enhancement/tools'
New-Item -ItemType Directory -Force -Path $toolFolder | Out-Null
$archivePath = Join-Path $toolFolder 'realesrgan.zip'
Invoke-WebRequest -Uri 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-windows.zip' -OutFile $archivePath
$expectedHash = 'ABC02804E17982A3BE33675E4D471E91EA374E65B70167ABC09E31ACB412802D'
if ((Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash -ne $expectedHash) { throw 'Unexpected upstream archive hash; inspect before running.' }
Expand-Archive -LiteralPath $archivePath -DestinationPath (Join-Path $toolFolder 'realesrgan') -Force
Write-Output 'Vulkan inference installed. CPU fallback additionally needs torch and upstream realesr-animevideov3.pth; see docs/IMAGE_ENHANCEMENT.md.'
