param(
    [string]$Version = "1.0.2.0",
    [string]$OutputDir = "msix-output",
    [string]$SourceIcon = ""
)

$ErrorActionPreference = "Stop"

# 1. Validar formato da versao (Major.Minor.Build.Revision)
if ($Version -notmatch '^\d+\.\d+\.\d+\.\d+$') {
    throw "Versao invalida: '$Version'. Use o formato numerico de 4 partes (ex.: 1.0.2.0)."
}

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
if ([string]::IsNullOrWhiteSpace($SourceIcon)) {
    $SourceIcon = Join-Path $repoRoot "public\icon.png"
}

if (-not (Test-Path $SourceIcon)) {
    throw "Icone fonte nao encontrado: $SourceIcon"
}

# Resolver OutputDir relativo ao diretorio atual se necessario
if (-not [System.IO.Path]::IsPathRooted($OutputDir)) {
    $OutputDir = Join-Path (Get-Location).Path $OutputDir
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$stagingRoot = Join-Path $OutputDir "_staging"
$pkgDir = Join-Path $stagingRoot "package"
$assetsDir = Join-Path $pkgDir "Assets"

if (Test-Path $stagingRoot) {
    Remove-Item -Path $stagingRoot -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $assetsDir | Out-Null

# 2. Gerar os 45 assets PNG oficiais a partir de public/icon.png
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile($SourceIcon)

try {
    function Save-ResizedPng {
        param(
            [string]$FileName,
            [int]$Width,
            [int]$Height,
            [double]$PaddingRatio = 0.0
        )

        $bmp = New-Object System.Drawing.Bitmap($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        try {
            $g.Clear([System.Drawing.Color]::Transparent)
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
            $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
            $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

            $availW = [int][Math]::Round($Width * (1.0 - 2.0 * $PaddingRatio))
            $availH = [int][Math]::Round($Height * (1.0 - 2.0 * $PaddingRatio))
            $side = [Math]::Min($availW, $availH)
            $x = [int][Math]::Floor(($Width - $side) / 2.0)
            $y = [int][Math]::Floor(($Height - $side) / 2.0)

            $destRect = New-Object System.Drawing.Rectangle($x, $y, $side, $side)
            $g.DrawImage($src, $destRect)

            $outPath = Join-Path $assetsDir $FileName
            $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
        } finally {
            $g.Dispose()
            $bmp.Dispose()
        }
    }

    # StoreLogo (base 50x50)
    Save-ResizedPng "StoreLogo.scale-100.png" 50 50
    Save-ResizedPng "StoreLogo.scale-125.png" 63 63
    Save-ResizedPng "StoreLogo.scale-150.png" 75 75
    Save-ResizedPng "StoreLogo.scale-200.png" 100 100
    Save-ResizedPng "StoreLogo.scale-400.png" 200 200

    # Square44x44Logo (base 44x44 + targetsize + unplated)
    Save-ResizedPng "Square44x44Logo.scale-100.png" 44 44
    Save-ResizedPng "Square44x44Logo.scale-125.png" 55 55
    Save-ResizedPng "Square44x44Logo.scale-150.png" 66 66
    Save-ResizedPng "Square44x44Logo.scale-200.png" 88 88
    Save-ResizedPng "Square44x44Logo.scale-400.png" 176 176
    Save-ResizedPng "Square44x44Logo.targetsize-16.png" 16 16
    Save-ResizedPng "Square44x44Logo.targetsize-24.png" 24 24
    Save-ResizedPng "Square44x44Logo.targetsize-32.png" 32 32
    Save-ResizedPng "Square44x44Logo.targetsize-48.png" 48 48
    Save-ResizedPng "Square44x44Logo.targetsize-256.png" 256 256
    Save-ResizedPng "Square44x44Logo.altform-unplated_targetsize-16.png" 16 16
    Save-ResizedPng "Square44x44Logo.altform-unplated_targetsize-24.png" 24 24
    Save-ResizedPng "Square44x44Logo.altform-unplated_targetsize-32.png" 32 32
    Save-ResizedPng "Square44x44Logo.altform-unplated_targetsize-48.png" 48 48
    Save-ResizedPng "Square44x44Logo.altform-unplated_targetsize-256.png" 256 256

    # SmallTile (base 71x71)
    Save-ResizedPng "SmallTile.scale-100.png" 71 71
    Save-ResizedPng "SmallTile.scale-125.png" 89 89
    Save-ResizedPng "SmallTile.scale-150.png" 107 107
    Save-ResizedPng "SmallTile.scale-200.png" 142 142
    Save-ResizedPng "SmallTile.scale-400.png" 284 284

    # Square150x150Logo (base 150x150)
    Save-ResizedPng "Square150x150Logo.scale-100.png" 150 150
    Save-ResizedPng "Square150x150Logo.scale-125.png" 188 188
    Save-ResizedPng "Square150x150Logo.scale-150.png" 225 225
    Save-ResizedPng "Square150x150Logo.scale-200.png" 300 300
    Save-ResizedPng "Square150x150Logo.scale-400.png" 600 600

    # Wide310x150Logo (base 310x150, icone centralizado com margem)
    Save-ResizedPng "Wide310x150Logo.scale-100.png" 310 150 0.12
    Save-ResizedPng "Wide310x150Logo.scale-125.png" 388 188 0.12
    Save-ResizedPng "Wide310x150Logo.scale-150.png" 465 225 0.12
    Save-ResizedPng "Wide310x150Logo.scale-200.png" 620 300 0.12
    Save-ResizedPng "Wide310x150Logo.scale-400.png" 1240 600 0.12

    # LargeTile (base 310x310)
    Save-ResizedPng "LargeTile.scale-100.png" 310 310 0.10
    Save-ResizedPng "LargeTile.scale-125.png" 388 388 0.10
    Save-ResizedPng "LargeTile.scale-150.png" 465 465 0.10
    Save-ResizedPng "LargeTile.scale-200.png" 620 620 0.10
    Save-ResizedPng "LargeTile.scale-400.png" 1240 1240 0.10

    # SplashScreen (base 620x300, icone centralizado com margem)
    Save-ResizedPng "SplashScreen.scale-100.png" 620 300 0.15
    Save-ResizedPng "SplashScreen.scale-125.png" 775 375 0.15
    Save-ResizedPng "SplashScreen.scale-150.png" 930 450 0.15
    Save-ResizedPng "SplashScreen.scale-200.png" 1240 600 0.15
    Save-ResizedPng "SplashScreen.scale-400.png" 2480 1200 0.15
} finally {
    $src.Dispose()
}

$generatedPngCount = (Get-ChildItem $assetsDir -Filter "*.png").Count
if ($generatedPngCount -ne 45) {
    throw "Esperados 45 assets PNG, mas foram gerados $generatedPngCount."
}
Write-Host "1/4 Gerados $generatedPngCount assets PNG em $assetsDir"

# 3. Escrever AppxManifest.xml (UTF-8 sem BOM) com a identidade reservada na Microsoft Store
# Usar [char] evita corrupcao de acentos quando o script .ps1 e lido pelo Windows PowerShell 5.1 sem BOM
$appDisplayName = "Sistema de Doa$([char]0x00E7)$([char]0x00F5)es"
$appShortName = "Doa$([char]0x00E7)$([char]0x00F5)es"
$publisherDisplayName = "Andr$([char]0x00E9) William de Souza"
$appDescription = "Plataforma filantr$([char]0x00F3)pica para conectar doadores a pessoas que precisam de itens."

$manifestContent = @"
<?xml version="1.0" encoding="utf-8"?>
<Package
  xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:uap10="http://schemas.microsoft.com/appx/manifest/uap/windows10/10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap uap10 rescap">

  <Identity
    Name="AndrWilliamdeSouza.SistemadeDoaes"
    Publisher="CN=2B420EBA-3C60-4C37-9AB4-812AA425CA15"
    Version="$Version"
    ProcessorArchitecture="neutral" />

  <Properties>
    <DisplayName>$appDisplayName</DisplayName>
    <PublisherDisplayName>$publisherDisplayName</PublisherDisplayName>
    <Logo>Assets\StoreLogo.png</Logo>
  </Properties>

  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0" />
    <uap10:HostRuntimeDependency
      Name="Microsoft.MicrosoftEdge.Stable"
      Publisher="CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US"
      MinVersion="1.0.0.0" />
  </Dependencies>

  <Resources>
    <Resource Language="pt-br" />
  </Resources>

  <Applications>
    <Application
      Id="App"
      uap10:HostId="PWA"
      uap10:Parameters="--app-id=ofdmffkhnalijkahokpkhlnmkiediheh --ip-edge-aumid=Microsoft.MicrosoftEdge.Stable_8wekyb3d8bbwe!MSEDGE --app-fallback-url=https://sistema-doacoes-app.pages.dev/ --display-mode=standalone --windows-store-app">
      <uap:VisualElements
        DisplayName="$appDisplayName"
        Description="$appDescription"
        BackgroundColor="#003366"
        Square150x150Logo="Assets\Square150x150Logo.png"
        Square44x44Logo="Assets\Square44x44Logo.png">
        <uap:DefaultTile
          Wide310x150Logo="Assets\Wide310x150Logo.png"
          Square71x71Logo="Assets\SmallTile.png"
          Square310x310Logo="Assets\LargeTile.png"
          ShortName="$appShortName" />
        <uap:SplashScreen
          Image="Assets\SplashScreen.png"
          BackgroundColor="#003366" />
      </uap:VisualElements>
    </Application>
  </Applications>

  <Capabilities>
    <rescap:Capability Name="runFullTrust" />
  </Capabilities>
</Package>
"@

$manifestPath = Join-Path $pkgDir "AppxManifest.xml"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($manifestPath, $manifestContent, $utf8NoBom)

# Validar sintaxe XML do manifest
[xml]$parsedManifest = Get-Content -Path $manifestPath -Raw -Encoding UTF8
Write-Host "2/4 AppxManifest.xml validado (Name=$($parsedManifest.Package.Identity.Name), Version=$($parsedManifest.Package.Identity.Version))"

# 4. Localizar makepri.exe e makeappx.exe no Windows SDK
function Find-SdkTool {
    param([string]$ToolName)
    $cmd = Get-Command $ToolName -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $kitsBin = "C:\Program Files (x86)\Windows Kits\10\bin"
    if (Test-Path $kitsBin) {
        $found = Get-ChildItem -Path $kitsBin -Recurse -Filter $ToolName -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -match '\\x64\\' } |
            Sort-Object FullName -Descending |
            Select-Object -First 1
        if ($found) { return $found.FullName }
    }
    return $null
}

$makepri = Find-SdkTool "makepri.exe"
$makeappx = Find-SdkTool "makeappx.exe"

if (-not $makepri -or -not $makeappx) {
    throw "Ferramentas do Windows SDK nao encontradas (makepri.exe / makeappx.exe). Instale o Windows SDK (ex.: winget install -e --id Microsoft.WindowsSDK.10.0.26100) ou execute via GitHub Actions (windows-latest)."
}

Write-Host "Usando makepri : $makepri"
Write-Host "Usando makeappx: $makeappx"

$priCfg = Join-Path $stagingRoot "priconfig.xml"
$priOut = Join-Path $pkgDir "resources.pri"
$outputMsix = Join-Path $OutputDir "SistemaDeDoacoes_${Version}_neutral.msix"

if (Test-Path $outputMsix) { Remove-Item $outputMsix -Force }

# 5. Gerar resources.pri
& $makepri createconfig /cf $priCfg /dq pt-BR_scale-100 /o
if ($LASTEXITCODE -ne 0) { throw "makepri createconfig falhou com codigo $LASTEXITCODE" }

& $makepri new /pr $pkgDir /cf $priCfg /mn $manifestPath /of $priOut /o
if ($LASTEXITCODE -ne 0) { throw "makepri new falhou com codigo $LASTEXITCODE" }
Write-Host "3/4 resources.pri gerado com sucesso"

# 6. Empacotar MSIX Store-ready (sem assinatura local — a Microsoft Store assina no upload)
& $makeappx pack /d $pkgDir /p $outputMsix /o
if ($LASTEXITCODE -ne 0) { throw "makeappx pack falhou com codigo $LASTEXITCODE" }

# 7. Validar estrutura ZIP do .msix gerado
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($outputMsix)
try {
    $entries = $zip.Entries | Select-Object -ExpandProperty FullName
    $required = @("AppxManifest.xml", "resources.pri", "AppxBlockMap.xml", "[Content_Types].xml")
    foreach ($req in $required) {
        if ($entries -notcontains $req) {
            throw "Arquivo obrigatorio ausente no MSIX: $req"
        }
    }
    $pngCount = ($entries | Where-Object { $_ -like "Assets/*.png" }).Count
    if ($pngCount -ne 45) {
        throw "Esperados 45 assets PNG dentro do MSIX, encontrados: $pngCount"
    }
    $sizeKB = [Math]::Round((Get-Item $outputMsix).Length / 1KB, 1)
    Write-Host "4/4 SUCESSO: $outputMsix ($sizeKB KB) | $($entries.Count) entradas | $pngCount assets PNG"
} finally {
    $zip.Dispose()
}

# Limpar staging temporario
Remove-Item -Path $stagingRoot -Recurse -Force
