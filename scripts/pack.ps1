<#
  pack.ps1 —— 把模板打成一个可分发的 zip（无 Python / 无外部工具，只用 .NET 自带的 System.IO.Compression）

  用法：
    powershell -ExecutionPolicy Bypass -File scripts/pack.ps1
    powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -WithElectron   # 连 Electron 运行时一起带上（对方不装依赖也能跑）
    powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -Out D:\where

  三条口径（都是踩过坑定的）：
    1) 排除物用「白名单式目录拷贝」，不靠 Compress-Archive 的 -Exclude —— 它对目录不生效，
       曾经把 node_modules 整包塞进去（几百 MB）。
    2) 先拷到 dist/stage 再压缩：这样 zip 里的一层目录名就是我们控制的 hollow-app，
       而不是「解压出来直接糊一桌子」。
    3) -WithElectron 需要本机已经 npm install 过；没装就明说并退回源码包，
       不许静默少东西（少 runtime 的包在别人手里就是打不开）。
    4) 本文件必须存成「UTF-8 带 BOM」，且读任何 UTF-8 文本都要显式写 -Encoding UTF8。
       PowerShell 5.1 不带 BOM 就按 GBK 解析本文件，中文注释里的字节会吞掉配对引号，
       表现是脚本连语法都过不去；读 package.json 同理，中文说明会吞掉 JSON 的收尾引号，
       报「未终止字符串」（此时脚本只建了目录，zip 一个字节都没写）。
      （改完先跑一次语法门：PSParser::Tokenize 不报错再谈打包。）
#>
[CmdletBinding()]
param(
  [switch]$WithElectron,
  [string]$Out = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$ver = (Get-Content -Raw -Encoding UTF8 -Path (Join-Path $root 'package.json') | ConvertFrom-Json).version
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
$distDir = if ($Out) { $Out } else { Join-Path $root 'dist' }
$stage = Join-Path $distDir 'stage'
$name = "hollow-app-$ver-$stamp"
$zip = Join-Path $distDir "$name.zip"

# 仓库里进不了包的东西：依赖、产物、本地偏好、临时脚本
$skipDirs = @('node_modules', 'dist', '.profile', '.tmp', '.git', '.vscode', '.idea')
$skipFiles = @('host/config.json')

Write-Host "源：$root"
Write-Host "目标：$zip"

if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$dst = Join-Path $stage 'hollow-app'
New-Item -ItemType Directory -Path $dst -Force | Out-Null

function Copy-Tree($srcDir, $dstDir) {
  Get-ChildItem -Force -Path $srcDir | ForEach-Object {
    $leaf = $_.Name
    if ($_.PSIsContainer) {
      if ($skipDirs -contains $leaf) { return }
      $to = Join-Path $dstDir $leaf
      New-Item -ItemType Directory -Path $to -Force | Out-Null
      Copy-Tree $_.FullName $to
    } else {
      $rel = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
      if ($skipFiles -contains $rel) { return }
      Copy-Item $_.FullName -Destination (Join-Path $dstDir $leaf)
    }
  }
}
Copy-Tree $root $dst

$runtimeNote = ''
$electronDist = Join-Path $root 'node_modules/electron/dist'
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

# 双击即用的启动器：绿色版 zip 解压以后不该还要求人会敲命令行。
# 文件内容全 ASCII（cmd 按系统 ANSI 码页解析 .bat，中文标题在 GBK 机器上会变乱码），
# 所以窗口的说明写在文件名上，而不是 echo 里。
$launchers = [ordered]@{
  '启动.bat'           = '--mode=frameless'
  '启动-overlay.bat'   = '--mode=overlay'
  '启动-纯净.bat'      = '--art=0 --vt=0'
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
# 不用 Compress-Archive：它在 5.1 里把条目名写成 hollow-app\scripts\... 这种反斜杠，
# 资源管理器能解，unzip 会当场警告「appears to use backslashes as path separators」并把
# 整条路径当成一个文件名落在当前目录。ZIP 规范要的是正斜杠，所以直接走 ZipArchive，
# 顺手把空目录（没有文件就没有条目，本来也不该进包）跳过。
# 条目名走 UTF-8：解出来的包中央目录三条 .bat 都是 flags=0x800（bit 11 = 名字是 UTF-8），
# 资源管理器 / 7-Zip 显示正常。⚠ Git Bash 自带 Info-ZIP 6.00 无视这个标志位，
# 按 CP437 解名字，于是它列出来是「ÕɻÕè¿.bat」——那是那把 unzip 的缺陷，不是包的缺陷。
# 这里显式传 entryNameEncoding 只是把「一定是 UTF-8+bit11」钉死，不靠 .NET 的码页回退。
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$fsZip = [System.IO.File]::Open($zip, [System.IO.FileMode]::Create)
$archive = New-Object System.IO.Compression.ZipArchive($fsZip, [System.IO.Compression.ZipArchiveMode]::Create, $false, [System.Text.Encoding]::UTF8)
$lv = [System.IO.Compression.CompressionLevel]::Optimal
$stageRoot = Join-Path $stage 'hollow-app'
Get-ChildItem -Recurse -File -Force -Path $stageRoot | ForEach-Object {
  $rel = 'hollow-app/' + $_.FullName.Substring($stageRoot.Length + 1).Replace('\', '/')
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

# 打完直接在资源管理器里选中它：找文件这件事不该让人自己翻目录。
# ⚠ 不去 Stop-Process explorer —— 那会把用户开着的其他文件夹窗口一起关掉。
try {
  Start-Process explorer.exe -ArgumentList '/select,', "`"$zip`""
} catch {
  Write-Warning "没能打开资源管理器：$($_.Exception.Message)"
}
