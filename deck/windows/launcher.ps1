# Opens apps for JSDeck. Reads one JSON request per line, answers with one JSON line.
# It never receives commands from the iPad: the server only passes targets found on this laptop.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$utf8 = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = $utf8
$in = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $utf8)

$canFocus = $true
try {
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class DeckWin {
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);
  [DllImport("user32.dll")] static extern void mouse_event(uint flags, uint x, uint y, uint data, UIntPtr extra);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  // Windows only lets the last program that had input bring a window forward,
  // so send an empty mouse move (moves nothing) first.
  public static void Unlock() { mouse_event(1, 0, 0, 0, UIntPtr.Zero); AllowSetForegroundWindow(-1); }
  public static bool Focus(IntPtr h) {
    if (IsIconic(h)) ShowWindowAsync(h, 9);
    Unlock(); SetForegroundWindow(h);
    System.Threading.Thread.Sleep(80);
    if (GetForegroundWindow() == h) return true;
    keybd_event(0x12, 0, 0, UIntPtr.Zero); SetForegroundWindow(h); keybd_event(0x12, 0, 2, UIntPtr.Zero);
    System.Threading.Thread.Sleep(80);
    return GetForegroundWindow() == h;
  }
}
'@
} catch { $canFocus = $false }

function Find-Window($names) {
  foreach ($n in $names) {
    if ($n -eq 'explorer') {
      # explorer.exe is always running (taskbar); only folder windows count
      $shell = New-Object -ComObject Shell.Application
      $last = [IntPtr]::Zero
      foreach ($w in @($shell.Windows())) { if ($w -and "$($w.FullName)" -like '*\explorer.exe') { $last = [IntPtr][long]$w.HWND } }
      if ($last -ne [IntPtr]::Zero) { return $last }
      continue
    }
    $p = Get-Process -Name $n -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
    if ($p) { return $p.MainWindowHandle }
  }
  return [IntPtr]::Zero
}

function Resolve-Apps($apps) {
  $start = @()
  try { $start = @(Get-StartApps) } catch {}
  $found = @{}
  foreach ($a in $apps) {
    if ($a.run) { $found[$a.id] = [string]$a.run; continue }
    foreach ($n in $a.names) {
      $hit = $start | Where-Object { $_.Name -like $n } | Sort-Object Name -Descending | Select-Object -First 1
      if ($hit) { $found[$a.id] = 'shell:AppsFolder\' + $hit.AppID; break }
    }
    # Portable copies have no Start menu entry but register a link type such as tg:
    if (-not $found[$a.id] -and $a.uri -and (Test-Path -LiteralPath "Registry::HKEY_CLASSES_ROOT\$($a.uri)")) { $found[$a.id] = "$($a.uri):" }
  }
  return $found
}

while ($null -ne ($line = $in.ReadLine())) {
  if (-not $line.Trim()) { continue }
  $id = 0
  try {
    $r = $line | ConvertFrom-Json
    $id = $r.id
    if ($r.cmd -eq 'resolve') { $out = @{ id = $id; ok = $true; found = (Resolve-Apps $r.apps) } }
    elseif ($r.cmd -eq 'open') {
      $h = [IntPtr]::Zero
      if ($canFocus) { try { $h = Find-Window $r.process } catch {} }
      if ($h -ne [IntPtr]::Zero) { [void][DeckWin]::Focus($h); $out = @{ id = $id; ok = $true; action = 'shown' } }
      else {
        if ($canFocus) { try { [DeckWin]::Unlock() } catch {} }
        Start-Process -FilePath $r.target
        $out = @{ id = $id; ok = $true; action = 'opened' }
      }
    }
    else { $out = @{ id = $id; ok = $false; error = 'Unknown request' } }
  } catch { $out = @{ id = $id; ok = $false; error = "$($_.Exception.Message)" } }
  [Console]::Out.WriteLine(($out | ConvertTo-Json -Compress -Depth 4))
  [Console]::Out.Flush()
}
