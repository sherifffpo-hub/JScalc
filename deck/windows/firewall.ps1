# Opens TCP port 8787 to the local network only. Run through allow-ipad.bat (needs admin).
$ErrorActionPreference = 'Stop'
$name = 'JSDeck (local network)'
Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $name -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8787 -RemoteAddress LocalSubnet -Profile Any | Out-Null
Write-Host 'Done: devices on this Wi-Fi can reach JSDeck on port 8787.'
# If "Cancel" was pressed on the first Windows prompt, Windows saved a block for Node.js, and a block wins over an allow
$blocks = @(Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue | Where-Object { $_.Program -like '*\node.exe' } | Get-NetFirewallRule | Where-Object { $_.Action -eq 'Block' -and $_.Direction -eq 'Inbound' -and $_.Enabled -eq 'True' })
if ($blocks.Count) {
  Write-Host "Windows also has $($blocks.Count) rule(s) that block Node.js, and those would still stop the iPad."
  if ((Read-Host 'Turn those rules off? (y/n)') -eq 'y') { $blocks | Disable-NetFirewallRule; Write-Host 'Turned off.' }
}
Write-Host 'To undo: open Windows Defender Firewall, Inbound Rules, and delete "JSDeck (local network)".'
