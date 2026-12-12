param(
  [Parameter(Mandatory = $true)][string]$OutputPath,
  [Parameter(Mandatory = $true)][string]$PowerShellPath,
  [Parameter(Mandatory = $true)][string]$ScriptPath,
  [Parameter(Mandatory = $true)][string]$IconPath,
  [Parameter(Mandatory = $true)][string]$WorkingDirectory
)
$ErrorActionPreference = 'Stop'
foreach ($value in @($PowerShellPath, $ScriptPath, $IconPath, $OutputPath, $WorkingDirectory)) {
  if ($value.Contains('"') -or $value.Contains("`n") -or $value.Contains("`r")) { throw 'Invalid shortcut path' }
}
$arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $ScriptPath + '"'
$shell = New-Object -ComObject WScript.Shell
try {
  $shortcut = $shell.CreateShortcut($OutputPath)
  $shortcut.TargetPath = $PowerShellPath
  $shortcut.Arguments = $arguments
  $shortcut.WorkingDirectory = $WorkingDirectory
  $shortcut.IconLocation = $IconPath + ',0'
  $shortcut.WindowStyle = 7
  $shortcut.Description = 'Launch the verified current Qiye release'
  $shortcut.Save()
  $saved = $shell.CreateShortcut($OutputPath)
  if ($saved.TargetPath -ne $PowerShellPath -or $saved.Arguments -ne $arguments -or $saved.IconLocation -ne ($IconPath + ',0')) {
    throw 'Shortcut verification failed'
  }
} finally {
  if ($saved) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($saved) }
  if ($shortcut) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shortcut) }
  [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shell)
}
