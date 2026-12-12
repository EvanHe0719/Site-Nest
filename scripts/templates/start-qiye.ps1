$ErrorActionPreference = 'Stop'

function Show-QiyeNotice([string]$Message) {
  Add-Type -AssemblyName System.Windows.Forms
  [void][System.Windows.Forms.MessageBox]::Show($Message, '栖页启动', 'OK', 'Information')
}

function Get-QiyeLaunchTarget([string]$ReleaseRoot) {
  $manifestPath = Join-Path $ReleaseRoot '.qiye-launcher.json'
  $manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($manifest.schema -ne 1 -or $manifest.productName -ne '栖页' -or $manifest.version -notmatch '^\d+\.\d+\.\d+$') {
    throw '固定启动入口记录无效，请重新生成目录版。'
  }
  $expected = Join-Path (Join-Path $manifest.version 'win-unpacked') '栖页.exe'
  if ($manifest.executable -cne $expected) { throw '固定入口目标与记录版本不一致，请重新生成目录版。' }
  $executable = [IO.Path]::GetFullPath((Join-Path $ReleaseRoot $expected))
  if (-not (Test-Path -LiteralPath $executable -PathType Leaf)) { throw '找不到新版程序，请保留完整的 release 目录后重试。' }
  $metadata = (Get-Item -LiteralPath $executable).VersionInfo
  $peVersions = @($manifest.version, ($manifest.version + '.0'))
  if ($metadata.ProductVersion -notin $peVersions -or $metadata.FileVersion -notin $peVersions) {
    throw '程序版本与固定入口记录不一致，请重新生成目录版。'
  }
  foreach ($relative in @('resources\app.asar', 'resources\app-icon.ico')) {
    if (-not (Test-Path -LiteralPath (Join-Path (Split-Path $executable) $relative) -PathType Leaf)) {
      throw '程序目录不完整，请保留整个 win-unpacked 文件夹。'
    }
  }
  return @{ executable = $executable; version = $manifest.version }
}

function Find-QiyeLaunchConflict($Processes, [string]$TargetExecutable, [string]$ProjectRoot) {
  $developmentExecutable = Join-Path $ProjectRoot 'node_modules\electron\dist\electron.exe'
  foreach ($process in $Processes) {
    if ($process.Name -ieq 'electron.exe') {
      if ($process.ExecutablePath -and $process.ExecutablePath -ieq $developmentExecutable) {
        return '项目开发版仍在运行。'
      }
      continue
    }
    if ($process.Name -ine '栖页.exe') { continue }
    if (-not $process.ExecutablePath) { return '检测到栖页仍在运行，但无法确认其版本。' }
    if ($process.ExecutablePath -ine $TargetExecutable) {
      return ('另一目录中的栖页仍在运行：' + "`n" + (Split-Path $process.ExecutablePath))
    }
  }
  return $null
}

try {
  $target = Get-QiyeLaunchTarget $PSScriptRoot
  # Limit to this Windows session; never inspect accounts, command lines or stop a process.
  $sessionId = [Diagnostics.Process]::GetCurrentProcess().SessionId
  $processes = @(Get-CimInstance Win32_Process -Filter "SessionId = $sessionId AND (Name = '栖页.exe' OR Name = 'electron.exe')" | Select-Object Name, ExecutablePath)
  $conflict = Find-QiyeLaunchConflict $processes $target.executable (Split-Path $PSScriptRoot)
  if ($conflict) {
    Show-QiyeNotice ($conflict + "`n`n" + '请先在旧版中选择“退出栖页”（包括托盘中的程序），然后再次点击“启动栖页”。' + "`n" + '本次目标版本：' + $target.version)
    exit 2
  }
  Start-Process -FilePath $target.executable -WorkingDirectory (Split-Path $target.executable)
} catch {
  Show-QiyeNotice ('未启动栖页：' + $_.Exception.Message)
  exit 1
}
