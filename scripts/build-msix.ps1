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

# アイコンは tauri icon で生成済みのものを使う
$assetsDir = New-Item -ItemType Directory -Path (Join-Path $layoutDir "Assets")
foreach ($icon in @("Square44x44Logo.png", "Square150x150Logo.png", "StoreLogo.png")) {
  Copy-Item (Join-Path $tauriDir "icons/$icon") $assetsDir
}
# タスクバーやスタートメニュー用。altform-unplated がないと Windows がアクセントカラーの背景を敷くため、
# exe と同じ見た目になるよう icon.ico から取り出した画像を入れる
foreach ($size in @(16, 24, 32, 48, 256)) {
  Copy-Item (Join-Path $tauriDir "icons/Square44x44Logo.targetsize-${size}_altform-unplated.png") $assetsDir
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
