# Microsoft Store に提出する MSIX パッケージを作る。
# `npm run tauri build` を実行した後に、Windows で実行する。
#
# 使い方:
#   pwsh scripts/build-msix.ps1
#
# 必要なもの:
#   Windows SDK (makeappx.exe と makepri.exe。GitHub Actions の windows-latest には入っている)
#
# 成果物:
#   src-tauri/target/msix/henkanhakase_<version>_x64.msix  … Partner Center にアップロードするパッケージ
#   src-tauri/target/msix/layout/                          … パッケージの中身。開発者モードで
#       Add-AppxPackage -Register src-tauri/target/msix/layout/AppxManifest.xml
#     を実行すると、署名なしでインストールして動作確認できる
#
# Store に提出するパッケージは Microsoft が署名するため、ここでは署名しない。

$ErrorActionPreference = "Stop"

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$tauriDir = Join-Path $root "src-tauri"
$releaseDir = Join-Path $tauriDir "target/release"
$msixSourceDir = Join-Path $tauriDir "msix"
$outDir = Join-Path $tauriDir "target/msix"
$layoutDir = Join-Path $outDir "layout"

# Store のバージョンは 4 桁で、最後の桁は 0 にする必要がある
$appVersion = (Get-Content (Join-Path $tauriDir "tauri.conf.json") -Raw | ConvertFrom-Json).version
$packageVersion = "$appVersion.0"

function Find-SdkTool([string]$name) {
  $tool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\$name" -ErrorAction SilentlyContinue |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending |
    Select-Object -First 1
  if (-not $tool) {
    throw "$name が見つかりません。Windows SDK をインストールしてください。"
  }
  return $tool.FullName
}

$makeappx = Find-SdkTool "makeappx.exe"
$makepri = Find-SdkTool "makepri.exe"

if (Test-Path $outDir) {
  Remove-Item $outDir -Recurse -Force
}
New-Item -ItemType Directory -Path $layoutDir | Out-Null

function Copy-Required([string]$source, [string]$destination, [string]$hint) {
  if (-not (Test-Path $source)) {
    throw "$source が見つかりません。$hint"
  }
  $parent = Split-Path $destination -Parent
  if (-not (Test-Path $parent)) {
    New-Item -ItemType Directory -Path $parent | Out-Null
  }
  Copy-Item $source $destination
}

# アプリ本体は Tauri のビルド結果を使う
Copy-Required (Join-Path $releaseDir "henkanhakase.exe") (Join-Path $layoutDir "henkanhakase.exe") `
  "先に npm run tauri build を実行してください。"

# 同梱の FFmpeg とライセンス類は、tauri-build が target/release に置くコピーではなくコピー元から集める。
# 新しい Cargo はビルドディレクトリの構成が変わり、tauri-build のコピー先が target/release からずれることがあるため
Copy-Required (Join-Path $tauriDir "binaries/henkanhakase-ffmpeg-x86_64-pc-windows-msvc.exe") `
  (Join-Path $layoutDir "henkanhakase-ffmpeg.exe") "先に scripts/build-ffmpeg.sh gpl windows でビルドしてください。"

# bundle.resources の「コピー元: 配置先」を再現する。Tauri と同じく後の設定が前の設定を上書きし、null は削除を表す。
# MSIX は GPL 版の FFmpeg を同梱する前提なので、Mac App Store 用の tauri.lgpl.conf.json は読まない
$resourceMap = [ordered]@{}
foreach ($config in @("tauri.conf.json", "tauri.windows.conf.json")) {
  $resources = (Get-Content (Join-Path $tauriDir $config) -Raw | ConvertFrom-Json).bundle.resources
  if (-not $resources) { continue }
  foreach ($resource in $resources.PSObject.Properties) {
    if ($null -eq $resource.Value) {
      $resourceMap.Remove($resource.Name)
    } else {
      $resourceMap[$resource.Name] = $resource.Value
    }
  }
}
foreach ($source in $resourceMap.Keys) {
  Copy-Required (Join-Path $tauriDir $source) (Join-Path $layoutDir $resourceMap[$source]) `
    "ライセンス類を生成・ダウンロードしてから実行してください。"
}

# アイコンは icons/icon.png (512px) から、Windows が要求する全サイズを生成する。
# 要求されたサイズや種類がないと、Windows は近い画像を拡大縮小したうえでアクセントカラーの背景(プレート)を敷く。
# 表示倍率 200% などでは 44px の画像しかないとこれが起きるため、Microsoft の推奨どおりに揃える
# https://learn.microsoft.com/windows/apps/design/style/iconography/app-icon-construction
Add-Type -AssemblyName System.Drawing
$iconSource = [System.Drawing.Image]::FromFile((Join-Path $tauriDir "icons/icon.png"))
function Save-Icon([int]$size, [string]$name) {
  $bitmap = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $attributes = New-Object System.Drawing.Imaging.ImageAttributes
  try {
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    # 縁に半透明のにじみが出ないようにする
    $attributes.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
    $graphics.DrawImage($iconSource, (New-Object System.Drawing.Rectangle 0, 0, $size, $size),
      0, 0, $iconSource.Width, $iconSource.Height, [System.Drawing.GraphicsUnit]::Pixel, $attributes)
    $bitmap.Save((Join-Path $assetsDir $name), [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $attributes.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
  }
}

$assetsDir = New-Item -ItemType Directory -Path (Join-Path $layoutDir "Assets")
try {
  # 表示倍率ごとの画像 (スタートメニューのタイル、ストアなど)
  $scales = @(100, 125, 150, 200, 400)
  foreach ($logo in @(@{ Name = "Square44x44Logo"; Size = 44 }, @{ Name = "Square150x150Logo"; Size = 150 }, @{ Name = "StoreLogo"; Size = 50 })) {
    foreach ($scale in $scales) {
      Save-Icon ([int][math]::Round($logo.Size * $scale / 100)) "$($logo.Name).scale-$scale.png"
    }
  }
  # タスクバー、スタートメニューの一覧、検索、エクスプローラーなどのピクセル指定の画像。
  # altform-unplated はダークテーマ、altform-lightunplated はライトテーマのときに背景なしで使われる
  foreach ($size in @(16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256)) {
    foreach ($form in @("", "_altform-unplated", "_altform-lightunplated")) {
      Save-Icon $size "Square44x44Logo.targetsize-$size$form.png"
    }
  }
} finally {
  $iconSource.Dispose()
}

(Get-Content (Join-Path $msixSourceDir "AppxManifest.xml") -Raw).Replace("{{VERSION}}", $packageVersion) |
  Set-Content (Join-Path $layoutDir "AppxManifest.xml") -Encoding utf8

# 言語ごとの表示名を resources.pri にまとめる。文字列は pri に入るので、元の resw はパッケージに含めない
Copy-Item (Join-Path $msixSourceDir "Strings") $layoutDir -Recurse
$priConfig = Join-Path $outDir "priconfig.xml"
& $makepri createconfig /cf $priConfig /dq ja-JP /pv 10.0.0 /o
if ($LASTEXITCODE -ne 0) { throw "makepri createconfig に失敗しました" }
# 既定の設定は言語ごとに pri を分割する(バンドル用)。単体の .msix では 1 つの resources.pri にまとめる
$priConfigXml = [xml](Get-Content $priConfig -Raw)
$packaging = $priConfigXml.resources.SelectSingleNode("packaging")
if ($packaging) { [void]$priConfigXml.resources.RemoveChild($packaging) }
$priConfigXml.Save($priConfig)
& $makepri new /pr $layoutDir /cf $priConfig /mn (Join-Path $layoutDir "AppxManifest.xml") /of (Join-Path $layoutDir "resources.pri") /o
if ($LASTEXITCODE -ne 0) { throw "makepri new に失敗しました" }
Remove-Item (Join-Path $layoutDir "Strings") -Recurse

$msixPath = Join-Path $outDir "henkanhakase_${packageVersion}_x64.msix"
& $makeappx pack /d $layoutDir /p $msixPath /o
if ($LASTEXITCODE -ne 0) { throw "makeappx pack に失敗しました" }

Write-Host "MSIX パッケージを作成しました: $msixPath"
