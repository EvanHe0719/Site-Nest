<#
.SYNOPSIS
Collect real packaged Windows taskbar metadata and native icons using an isolated profile.
.DESCRIPTION
Launches only the specified executable, with QIYE_TEST_USER_DATA and concurrent-test mode.
Reads the main window's IPropertyStore and HICONs, then terminates its own process tree.
Hidden launch is respected on PowerShell 7; its titled Chromium main window is still inspected.
Writes a JSON report and PNG icon samples. No user profile, pinned shortcut, or Explorer cache is changed.
Optional expected values turn this diagnostic into a release assertion and return a failure on mismatch.
ExpectedIconPath is the ICO path without the trailing resource index; index zero is required.
.EXAMPLE
$exe = (Resolve-Path 'release/0.5.36/win-unpacked/栖页.exe').Path
$icon = Join-Path (Split-Path $exe) 'resources/app-icon.ico'
./scripts/verify-taskbar-icon.ps1 -Executable $exe -OutputPrefix '.codex-artifacts/taskbar-native' -ExpectedAppId 'local.qiye.sitehub' -ExpectedIconPath $icon -ExpectedRelaunchCommand ('"' + $exe + '"')
#>
param(
  [Parameter(Mandatory = $true)][string]$Executable,
  [Parameter(Mandatory = $true)][string]$OutputPrefix,
  [string]$ExpectedAppId,
  [string]$ExpectedIconPath,
  [string]$ExpectedRelaunchCommand
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class TaskbarNativeProbe {
  [StructLayout(LayoutKind.Sequential)] public struct PropertyKey {
    public Guid formatId; public uint propertyId;
    public PropertyKey(Guid format, uint id) { formatId = format; propertyId = id; }
  }
  [StructLayout(LayoutKind.Explicit, Size = 24)] public struct PropVariant {
    [FieldOffset(0)] public ushort variantType;
    [FieldOffset(8)] public IntPtr pointer;
    [FieldOffset(8)] public int integer;
  }
  [ComImport, Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IPropertyStore {
    [PreserveSig] int GetCount(out uint count);
    [PreserveSig] int GetAt(uint index, out PropertyKey key);
    [PreserveSig] int GetValue(ref PropertyKey key, out PropVariant value);
    [PreserveSig] int SetValue(ref PropertyKey key, ref PropVariant value);
    [PreserveSig] int Commit();
  }
  [DllImport("shell32.dll")] static extern int SHGetPropertyStoreForWindow(IntPtr window, ref Guid iid, out IPropertyStore store);
  [DllImport("ole32.dll")] static extern int PropVariantClear(ref PropVariant value);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int length);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder text, int length);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindow callback, IntPtr parameter);
  delegate bool EnumWindow(IntPtr window, IntPtr parameter);
  [DllImport("user32.dll", SetLastError = true)] public static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr wparam, IntPtr lparam, uint flags, uint timeout, out IntPtr result);
  [DllImport("user32.dll", EntryPoint = "GetClassLongPtrW")] static extern IntPtr GetClassLongPtr64(IntPtr window, int index);
  [DllImport("user32.dll", EntryPoint = "GetClassLongW")] static extern uint GetClassLong32(IntPtr window, int index);
  public static IntPtr ClassIcon(IntPtr window, bool small) { return IntPtr.Size == 8 ? GetClassLongPtr64(window, small ? -34 : -14) : new IntPtr(GetClassLong32(window, small ? -34 : -14)); }
  public static IntPtr[] Windows(uint pid) {
    var result = new List<IntPtr>();
    EnumWindows((window, parameter) => { uint owner; GetWindowThreadProcessId(window, out owner); if (owner == pid) result.Add(window); return true; }, IntPtr.Zero);
    return result.ToArray();
  }
  public static bool IsMainWindow(IntPtr window, string productName) {
    var title = new StringBuilder(256);
    var windowClass = new StringBuilder(256);
    GetWindowText(window, title, title.Capacity);
    GetClassName(window, windowClass, windowClass.Capacity);
    return title.ToString() == productName && windowClass.ToString().StartsWith("Chrome_WidgetWin_");
  }
  public static Dictionary<string, object> Properties(IntPtr window) {
    var result = new Dictionary<string, object>();
    Guid iid = new Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99");
    IPropertyStore store;
    int hr = SHGetPropertyStoreForWindow(window, ref iid, out store);
    result["storeHResult"] = hr;
    if (hr != 0) return result;
    try {
      var names = new Dictionary<uint, string> { {5, "AppUserModelId"}, {2, "RelaunchCommand"}, {3, "RelaunchIconResource"}, {4, "RelaunchDisplayNameResource"} };
      foreach (var item in names) {
        var key = new PropertyKey(new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), item.Key);
        PropVariant value;
        int valueHr = store.GetValue(ref key, out value);
        try {
          result[item.Value + "HResult"] = valueHr;
          result[item.Value + "VariantType"] = value.variantType;
          result[item.Value] = value.variantType == 31 ? Marshal.PtrToStringUni(value.pointer) : value.variantType == 8 ? Marshal.PtrToStringBSTR(value.pointer) : null;
        } finally { PropVariantClear(ref value); }
      }
    } finally { Marshal.ReleaseComObject(store); }
    return result;
  }
}
'@

function Save-Icon([IntPtr]$Handle, [string]$Path) {
  if ($Handle -eq [IntPtr]::Zero) { return $null }
  $borrowed = [System.Drawing.Icon]::FromHandle($Handle)
  $copy = $borrowed.Clone()
  try {
    $bitmap = $copy.ToBitmap()
    try {
      $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
      return [ordered]@{ path = $Path; width = $bitmap.Width; height = $bitmap.Height; sha256 = (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash }
    } finally { $bitmap.Dispose() }
  } finally { $copy.Dispose() }
}

$exePath = (Resolve-Path -LiteralPath $Executable).Path
$prefixPath = [IO.Path]::GetFullPath($OutputPrefix)
$outputDirectory = [IO.Path]::GetDirectoryName($prefixPath)
[IO.Directory]::CreateDirectory($outputDirectory) | Out-Null
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$profilePath = Join-Path $tempRoot ('qiye-taskbar-native-' + [Guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($profilePath) | Out-Null
$child = $null
$result = [ordered]@{ executable = $exePath; productVersion = (Get-Item -LiteralPath $exePath).VersionInfo.ProductVersion; executableSha256 = (Get-FileHash -LiteralPath $exePath -Algorithm SHA256).Hash; collectedAt = (Get-Date).ToString('o'); isolatedProfile = $true }
try {
  $start = New-Object System.Diagnostics.ProcessStartInfo
  $start.FileName = $exePath
  $start.WorkingDirectory = [IO.Path]::GetDirectoryName($exePath)
  $start.UseShellExecute = $false
  $start.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
  $start.EnvironmentVariables['QIYE_TEST_USER_DATA'] = $profilePath
  $start.EnvironmentVariables['QIYE_ALLOW_TEST_CONCURRENT_INSTANCE'] = 'true'
  $start.EnvironmentVariables['ELECTRON_DISABLE_SECURITY_WARNINGS'] = 'true'
  $child = [System.Diagnostics.Process]::Start($start)
  $deadline = (Get-Date).AddSeconds(25)
  $window = [IntPtr]::Zero
  do {
    Start-Sleep -Milliseconds 250
    if ($child.HasExited) { throw "Isolated application exited before a main window became available." }
    foreach ($candidate in [TaskbarNativeProbe]::Windows([uint32]$child.Id)) {
      if ([TaskbarNativeProbe]::IsMainWindow($candidate, (Get-Item -LiteralPath $exePath).VersionInfo.ProductName)) { $window = $candidate; break }
    }
  } while ($window -eq [IntPtr]::Zero -and (Get-Date) -lt $deadline)
  if ($window -eq [IntPtr]::Zero) { throw "No titled Chromium main window within 25 seconds." }
  Start-Sleep -Milliseconds 1000
  $result.processId = $child.Id
  $result.windowHandle = $window.ToInt64()
  $result.windowVisible = [TaskbarNativeProbe]::IsWindowVisible($window)
  $result.windowProperties = [TaskbarNativeProbe]::Properties($window)
  $icons = [ordered]@{}
  foreach ($kind in 0,1,2) {
    $iconHandle = [IntPtr]::Zero
    $messageResult = [TaskbarNativeProbe]::SendMessageTimeout($window, 0x007F, [IntPtr]$kind, [IntPtr]::Zero, 2, 2000, [ref]$iconHandle)
    $icons["wmGetIcon$kind"] = Save-Icon $iconHandle ($prefixPath + "-wm-icon-$kind.png")
  }
  $icons.classBig = Save-Icon ([TaskbarNativeProbe]::ClassIcon($window, $false)) ($prefixPath + '-class-big.png')
  $icons.classSmall = Save-Icon ([TaskbarNativeProbe]::ClassIcon($window, $true)) ($prefixPath + '-class-small.png')
  $associated = [System.Drawing.Icon]::ExtractAssociatedIcon($exePath)
  try { $icons.executableAssociated = Save-Icon $associated.Handle ($prefixPath + '-exe-associated.png') } finally { $associated.Dispose() }
  $result.icons = $icons
  $result.hasOAuthToken = Test-Path -LiteralPath (Join-Path $profilePath 'google-oauth-token.json')
} finally {
  if ($null -ne $child) {
    if (-not $child.HasExited) { & taskkill.exe /PID $child.Id /T /F | Out-Null }
    $child.Dispose()
  }
  $verifiedProfile = [IO.Path]::GetFullPath($profilePath)
  if ([IO.Path]::GetDirectoryName($verifiedProfile) -ne $tempRoot -or -not [IO.Path]::GetFileName($verifiedProfile).StartsWith('qiye-taskbar-native-')) { throw 'Refusing unexpected cleanup target.' }
  if ((Get-Item -LiteralPath $verifiedProfile).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Refusing reparse point cleanup target.' }
  for ($cleanupAttempt = 0; $cleanupAttempt -lt 10; $cleanupAttempt += 1) {
    try {
      Remove-Item -LiteralPath $verifiedProfile -Recurse -Force
      break
    } catch {
      if ($cleanupAttempt -eq 9) { throw }
      Start-Sleep -Milliseconds 300
    }
  }
  $result.profileRemoved = -not (Test-Path -LiteralPath $verifiedProfile)
}
$expectations = [ordered]@{}
$failures = New-Object 'System.Collections.Generic.List[string]'
if ($PSBoundParameters.ContainsKey('ExpectedAppId')) {
  $passed = $result.windowProperties.AppUserModelId -ceq $ExpectedAppId
  $expectations.AppUserModelId = [ordered]@{ expected = $ExpectedAppId; passed = $passed }
  if (-not $passed) { $failures.Add('AppUserModelId does not match the expected value.') }
}
if ($PSBoundParameters.ContainsKey('ExpectedIconPath')) {
  $expectedIconResource = [IO.Path]::GetFullPath($ExpectedIconPath) + ',0'
  $passed = $result.windowProperties.RelaunchIconResource -ieq $expectedIconResource
  $expectations.RelaunchIconResource = [ordered]@{ expected = $expectedIconResource; passed = $passed }
  if (-not $passed) { $failures.Add('RelaunchIconResource does not match the expected ICO path and resource index.') }
  if (-not (Test-Path -LiteralPath ([IO.Path]::GetFullPath($ExpectedIconPath)) -PathType Leaf)) { $failures.Add('The expected ICO resource file does not exist.') }
}
if ($PSBoundParameters.ContainsKey('ExpectedRelaunchCommand')) {
  $passed = $result.windowProperties.RelaunchCommand -ceq $ExpectedRelaunchCommand
  $expectations.RelaunchCommand = [ordered]@{ expected = $ExpectedRelaunchCommand; passed = $passed }
  if (-not $passed) { $failures.Add('RelaunchCommand does not match the expected command.') }
}
$result.expectations = $expectations
$result.expectationsPassed = $failures.Count -eq 0
$result | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath ($prefixPath + '.json') -Encoding UTF8
$result | ConvertTo-Json -Depth 8
if ($failures.Count -gt 0) { throw ($failures -join ' ') }
