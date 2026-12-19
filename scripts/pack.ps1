<#
  pack.ps1 —— 把某个程序打成一个可分发的 zip（无 Python / 无外部工具，只用 .NET 自带的 System.IO.Compression）

  用法：
    powershell -ExecutionPolicy Bypass -File scripts/pack.ps1                     # 默认 shell 源码包
    powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -App example        # example 源码包
    powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -App all            # 两个各打一个
    powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -WithElectron       # 连 Electron 运行时一起带上
    powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -App example -WithElectron
    powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -Out D:\where -NoReveal

  口径（都是踩过坑定的）：
    1) 排除物用「白名单式目录拷贝」，不靠 Compress-Archive 的 -Exclude —— 它对目录不生效，
       曾经把 node_modules 整包塞进去（几百 MB）。
    2) 先拷到 dist/stage-<app> 再压缩：zip 里的一层目录名是 hollow-<app>，解压不会糊一桌子。
    3) shell 包**不含 example/**（空壳就是空壳，没有样例页/样例脚本）；
       example 包带共享平台（根 web/assets、host、chrome）+ example/，启动器显式带 --app=example。
    4) -WithElectron 需要本机已经 npm install 过；没装就明说并退回源码包，不许静默少东西。
    5) 本文件必须存成「UTF-8 带 BOM」，且读任何 UTF-8 文本都要显式写 -Encoding UTF8。
       PowerShell 5.1 不带 BOM 就按 GBK 解析本文件，中文注释里的字节会吞掉配对引号。
       （改完先跑一次语法门：PSParser::Tokenize 不报错再谈打包。）
#>
[CmdletBinding()]
param(
  [ValidateSet('shell', 'example', 'all')]
  [string]$App = 'shell',
  [switch]$WithElectron,
  [string]$Out = '',
  [switch]$NoReveal
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$ver = (Get-Content -Raw -Encoding UTF8 -Path (Join-Path $root 'package.json') | ConvertFrom-Json).version
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
if ($Out) {
  if (-not (Test-Path -LiteralPath $Out)) { New-Item -ItemType Directory -Path $Out -Force | Out-Null }
  # 转成绝对路径：zip 条目名要用 FullName.Substring(stageRoot.Length) 切，相对根会切错位置
  $distDir = (Resolve-Path -LiteralPath $Out).Path
} else {
  $distDir = (Join-Path $root 'dist')
}
$distDir = [System.IO.Path]::GetFullPath($distDir)
$electronDist = Join-Path $root 'node_modules/electron/dist'

# 仓库里进不了包的东西：依赖、产物、运行期状态、本地偏好、临时脚本
$skipBase = @('node_modules', 'dist', '.profile', 'logs', '.tmp', '.git', '.vscode', '.idea')

function Copy-Tree($srcDir, $dstDir, $skipDirs, $skipFiles) {
  Get-ChildItem -Force -Path $srcDir | ForEach-Object {
    $leaf = $_.Name
    if ($_.PSIsContainer) {
      if ($skipDirs -contains $leaf) { return }
      $to = Join-Path $dstDir $leaf
      New-Item -ItemType Directory -Path $to -Force | Out-Null
      Copy-Tree $_.FullName $to $skipDirs $skipFiles
    } else {
      $rel = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
      if ($skipFiles -contains $rel) { return }
      Copy-Item $_.FullName -Destination (Join-Path $dstDir $leaf)
    }
  }
}

$apps = if ($App -eq 'all') { @('shell', 'example') } else { @($App) }
$built = @()

foreach ($appId in $apps) {
  $name = "hollow-$appId-$ver-$stamp"
  $zip = Join-Path $distDir "$name.zip"
  $stage = Join-Path $distDir "stage-$appId"
  Write-Host "程序：$appId"
  Write-Host "源：$root"
  Write-Host "目标：$zip"

  if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
  New-Item -ItemType Directory -Path $stage -Force | Out-Null
  $dst = Join-Path $stage $name
  New-Item -ItemType Directory -Path $dst -Force | Out-Null

  $skipDirs = $skipBase
  # shell 包不带样例程序：example/ 整目录不进包（文档里提到的样例页除外，源码包里再讲）
  if ($appId -eq 'shell') { $skipDirs = $skipDirs + @('example') }
  $skipFiles = @('host/config.json')
  Copy-Tree $root $dst $skipDirs $skipFiles

  $runtimeNote = ''
  if ($WithElectron) {
    if (Test-Path $electronDist) {
      New-Item -ItemType Directory -Path (Join-Path $dst 'runtime') -Force | Out-Null
      Copy-Item -Recurse $electronDist (Join-Path $dst 'runtime/electron')
      $runtimeNote = '已内置 Electron 运行时'
    } else {
      $runtimeNote = '⚠ 未内置运行时：本机没有 node_modules/electron/dist，先跑一次 npm install'
      Write-Warning $runtimeNote
    }
  } else {
    $runtimeNote = '源码包：对方需要 npm install（或自己拷一份 electron/dist）'
  }

  # 双击即用的启动器：内容全 ASCII（cmd 按系统 ANSI 码页解析 .bat），
  # 程序选择用 --app=<id> 显式传入，不猜当前目录里有什么。
  $launchers = [ordered]@{
    '启动.bat'         = "--app=$appId --mode=frameless"
    '启动-overlay.bat' = "--app=$appId --mode=overlay"
    '启动-纯净.bat'    = "--app=$appId --art=0 --vt=0"
  }
  foreach ($k in $launchers.Keys) {
    $bat = @(
      '@echo off',
      'setlocal',
      'pushd "%~dp0"',
      'set "EXE=runtime\electron\electron.exe"',
      'if not exist "%EXE%" set "EXE=node_modules\.bin\electron.cmd"',
      'if not exist "%EXE%" (echo electron runtime not found. run: npm install & pause & exit /b 1)',
      ('call "%EXE%" host\main.js ' + $launchers[$k]),
      'popd'
    ) -join "`r`n"
    Set-Content -Path (Join-Path $dst $k) -Value $bat -Encoding ascii
  }

  if (Test-Path $zip) { Remove-Item $zip -Force }
  # 不用 Compress-Archive：它在 5.1 里把条目名写成反斜杠，unzip 会警告并把整条路径当一个文件名。
  # 直接走 ZipArchive：正斜杠、UTF-8 条目名（bit 11）、跳过空目录。
  Add-Type -AssemblyName System.IO.Compression
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $fsZip = [System.IO.File]::Open($zip, [System.IO.FileMode]::Create)
  $archive = New-Object System.IO.Compression.ZipArchive($fsZip, [System.IO.Compression.ZipArchiveMode]::Create, $false, [System.Text.Encoding]::UTF8)
  $lv = [System.IO.Compression.CompressionLevel]::Optimal
  $stageRoot = Join-Path $stage $name
  Get-ChildItem -Recurse -File -Force -Path $stageRoot | ForEach-Object {
    $rel = $name + '/' + $_.FullName.Substring($stageRoot.Length + 1).Replace('\', '/')
    $entry = $archive.CreateEntry($rel, $lv)
    $src = [System.IO.File]::OpenRead($_.FullName); $dstStream = $entry.Open()
    $src.CopyTo($dstStream); $dstStream.Dispose(); $src.Dispose()
  }
  $archive.Dispose(); $fsZip.Dispose()
  Remove-Item $stage -Recurse -Force

  $size = (Get-Item $zip).Length
  $mb = [math]::Round($size / 1MB, 1)
  Write-Host ""
  Write-Host "已打包：$zip　·　$mb MB　·　$runtimeNote"
  $built += $zip
}

# 打完在资源管理器里选中最后一个产物（-NoReveal 可关，CI/脚本里用）。
if (-not $NoReveal -and $built.Count -gt 0) {
  try {
    $lastZip = $built[$built.Count - 1]
    Start-Process explorer.exe -ArgumentList '/select,', "`"$lastZip`""
  } catch {
    Write-Warning "没能打开资源管理器：$($_.Exception.Message)"
  }
}
