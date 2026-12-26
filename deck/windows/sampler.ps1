# Reads this laptop's sensors for JSDeck and prints one JSON line about every 2 seconds.
# Read-only, needs no admin. A sensor the laptop does not have is sent as null.
param([int]$ParentId = 0, [int]$Rounds = 0)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

function Try-Read([scriptblock]$b) { try { & $b } catch { $null } }
function Cim($class, $ns = 'root/cimv2', $filter = $null) {
  if ($filter) { Get-CimInstance -Namespace $ns -ClassName $class -Filter $filter } else { Get-CimInstance -Namespace $ns -ClassName $class }
}
function Send($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 5)); [Console]::Out.Flush() }

function Read-Machine {
  $os = Try-Read { Cim Win32_OperatingSystem }
  $cs = Try-Read { Cim Win32_ComputerSystem }
  $cpu = Try-Read { Cim Win32_Processor | Select-Object -First 1 }
  $v = Try-Read { Cim Win32_VideoController | Where-Object { $_.CurrentHorizontalResolution } | Select-Object -First 1 }
  @{ maker = "$($cs.Manufacturer)"; model = $(if ("$($cs.Manufacturer)" -like 'LENOVO*' -and $cs.SystemFamily) { "$($cs.SystemFamily)" } else { "$($cs.Model)" }); os = ("$($os.Caption)" -replace '^Microsoft ', '').Trim(); build = "$($os.BuildNumber)"
     cpu = "$($cpu.Name)".Trim(); cores = $cpu.NumberOfCores; threads = $cpu.NumberOfLogicalProcessors
     screen = $(if ($v) { "$($v.CurrentHorizontalResolution) x $($v.CurrentVerticalResolution), $($v.CurrentRefreshRate) Hz" }) }
}

function Read-Temp {
  # ACPI thermal zones, in tenths of a kelvin. Some laptops report a fixed or empty zone.
  $max = $null
  foreach ($z in @(Cim Win32_PerfFormattedData_Counters_ThermalZoneInformation)) {
    $t = 0
    if ($z.HighPrecisionTemperature) { $t = $z.HighPrecisionTemperature / 10 - 273.15 } elseif ($z.Temperature) { $t = $z.Temperature - 273.15 }
    if ($t -gt 5 -and $t -lt 125 -and ($null -eq $max -or $t -gt $max)) { $max = $t }
  }
  if ($null -ne $max) { [math]::Round($max) }
}

function Read-Mhz {
  $c = Cim Win32_PerfFormattedData_Counters_ProcessorInformation 'root/cimv2' "Name='_Total'"
  if ($c.ProcessorFrequency) { [math]::Round($c.ProcessorFrequency * $(if ($c.PercentProcessorPerformance) { $c.PercentProcessorPerformance } else { 100 }) / 100) }
}

$script:full = $null; $script:design = $null; $script:cycles = $null
function Read-BatteryStatic {
  $script:full = Try-Read { (Cim BatteryFullChargedCapacity 'root/wmi' | Measure-Object FullChargedCapacity -Sum).Sum }
  $script:design = Try-Read { (Cim BatteryStaticData 'root/wmi' | Measure-Object DesignedCapacity -Sum).Sum }
  $script:cycles = Try-Read { (Cim BatteryCycleCount 'root/wmi' | Measure-Object CycleCount -Maximum).Maximum }
}
function Read-Battery {
  $b = @(Try-Read { Cim Win32_Battery })[0]
  if (-not $b) { return $null }
  $s = @(Try-Read { Cim BatteryStatus 'root/wmi' })[0]
  $plugged = $b.BatteryStatus -ne 1; $charging = @(6, 7, 8, 9) -contains [int]$b.BatteryStatus
  $watts = $null; $min = $null; $volts = $null
  if ($s) {
    $plugged = [bool]$s.PowerOnline; $charging = [bool]$s.Charging
    if ($s.Voltage) { $volts = [math]::Round($s.Voltage / 1000, 2) }
    if ($s.Discharging -and $s.DischargeRate -gt 0) { $watts = [math]::Round(-$s.DischargeRate / 1000, 1); $min = [math]::Round(60 * $s.RemainingCapacity / $s.DischargeRate) }
    elseif ($s.Charging -and $s.ChargeRate -gt 0) { $watts = [math]::Round($s.ChargeRate / 1000, 1); if ($script:full) { $min = [math]::Round(60 * [math]::Max(0, $script:full - $s.RemainingCapacity) / $s.ChargeRate) } }
  }
  if ($null -eq $min -and -not $plugged -and $b.EstimatedRunTime -gt 0 -and $b.EstimatedRunTime -lt 6000) { $min = [int]$b.EstimatedRunTime }
  @{ percent = [math]::Min(100, [int]$b.EstimatedChargeRemaining); plugged = $plugged; charging = $charging; minutes = $min; watts = $watts; volts = $volts
     health = $(if ($script:full -and $script:design) { [math]::Min(100, [math]::Round(100 * $script:full / $script:design)) }); cycles = $(if ($script:cycles) { $script:cycles }) }
}

$script:netLast = $null
function Read-Net {
  $n = [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object {
    $_.OperationalStatus -eq 'Up' -and $_.NetworkInterfaceType -ne 'Loopback' -and @($_.GetIPProperties().GatewayAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' }).Count
  } | Sort-Object { if ($_.NetworkInterfaceType -eq 'Wireless80211') { 0 } else { 1 } } | Select-Object -First 1
  if (-not $n) { return $null }
  $s = $n.GetIPStatistics(); $now = [DateTime]::UtcNow; $down = $null; $up = $null; $l = $script:netLast
  if ($l -and $l.id -eq $n.Id) { $sec = ($now - $l.at).TotalSeconds; if ($sec -gt 0) { $down = [math]::Max(0, [math]::Round(($s.BytesReceived - $l.rx) / $sec)); $up = [math]::Max(0, [math]::Round(($s.BytesSent - $l.tx) / $sec)) } }
  $script:netLast = @{ id = $n.Id; at = $now; rx = $s.BytesReceived; tx = $s.BytesSent }
  $r = @{ name = $n.Name; mbps = [math]::Round($n.Speed / 1e6); down = $down; up = $up; ssid = $script:ssid; signal = $script:signal }
  $r
}
$script:ssid = $null; $script:signal = $null
function Read-Wifi {
  # The words are translated on non-English Windows, "SSID" and "%" are not
  $script:ssid = $null; $script:signal = $null
  foreach ($l in @(netsh wlan show interfaces 2>$null)) {
    if (-not $script:ssid -and $l -match '^\s*SSID\s*:\s*(.+?)\s*$') { $script:ssid = $Matches[1] }
    if ($null -eq $script:signal -and $l -match ':\s*(\d{1,3})\s*%') { $script:signal = [int]$Matches[1] }
  }
}

$script:nv = Get-Command nvidia-smi -ErrorAction SilentlyContinue
function Read-Gpu($plugged) {
  $list = @()
  # Same figure as Task Manager: the busiest engine of each card
  $eng = @{}
  foreach ($e in @(Cim Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine 'root/cimv2' 'UtilizationPercentage > 0')) {
    if ($e.Name -match 'luid_(0x\w+?_0x\w+?)_phys_\d+_eng_(\d+)') { $luid = $Matches[1]; $k = $Matches[2]; if (-not $eng[$luid]) { $eng[$luid] = @{} }; $eng[$luid][$k] += [double]$e.UtilizationPercentage }
  }
  $load = 0
  foreach ($c in $eng.Values) { $m = ($c.Values | Measure-Object -Maximum).Maximum; if ($m -gt $load) { $load = $m } }
  # nvidia-smi keeps the big card awake, so ask it only while plugged in
  if ($script:nv -and $plugged) {
    foreach ($l in @(Try-Read { & $script:nv.Source '--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw' '--format=csv,noheader,nounits' 2>$null })) {
      $f = "$l" -split '\s*,\s*'
      if ($f.Count -lt 6) { continue }
      $num = @($f[1..5] | ForEach-Object { $d = 0.0; if ([double]::TryParse($_, 'Float', [Globalization.CultureInfo]::InvariantCulture, [ref]$d)) { $d } else { $null } })
      $list += @{ name = $f[0]; load = $num[0]; temp = $num[1]; memUsed = $(if ($null -ne $num[2]) { $num[2] * 1MB }); memTotal = $(if ($null -ne $num[3]) { $num[3] * 1MB }); watts = $num[4] }
    }
  }
  if (-not $list.Count) {
    $mem = Try-Read { (Cim Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory | Measure-Object TotalCommitted -Sum).Sum }
    $list = @(@{ name = $script:gpuName; load = [math]::Min(100, [math]::Round($load)); temp = $null; memUsed = $mem; memTotal = $null; watts = $null })
  }
  , $list
}

$script:procLast = @{}; $script:procAt = $null
function Read-Procs {
  $now = [DateTime]::UtcNow; $sec = if ($script:procAt) { ($now - $script:procAt).TotalSeconds } else { 0 }
  $cur = @{}; $by = @{}; $open = @{}; $count = 0
  foreach ($p in [Diagnostics.Process]::GetProcesses()) {
    $count++
    try {
      $n = $p.ProcessName
      if ($p.Id -eq 0 -or $n -eq 'Memory Compression') { continue }
      if (-not $by[$n]) { $by[$n] = @{ n = $n; c = 0.0; m = 0.0 } }
      $by[$n].m += $p.WorkingSet64
      if ($n -ne 'explorer' -and $p.MainWindowHandle -ne [IntPtr]::Zero) { $open[$n] = 1 }
      $t = $p.TotalProcessorTime.TotalSeconds   # protected system processes refuse this
      $cur[$p.Id] = $t
      if ($sec -gt 0 -and $script:procLast.ContainsKey($p.Id)) { $by[$n].c += [math]::Max(0, 100 * ($t - $script:procLast[$p.Id]) / $sec / [Environment]::ProcessorCount) }
    } catch {} finally { $p.Dispose() }
  }
  $script:procLast = $cur; $script:procAt = $now
  if (Try-Read { @((New-Object -ComObject Shell.Application).Windows() | Where-Object { "$($_.FullName)" -like '*\explorer.exe' }).Count }) { $open['explorer'] = 1 }
  $top = @($by.Values | Sort-Object { $_.c } -Descending | Select-Object -First 3) + @($by.Values | Sort-Object { $_.m } -Descending | Select-Object -First 8)
  $seen = @{}
  $top = @($top | Where-Object { -not $seen[$_.n] -and ($seen[$_.n] = 1) } | Select-Object -First 8 | ForEach-Object { @{ n = $_.n; c = [math]::Round($_.c, 1); m = $_.m } })
  @{ procs = $top; procCount = $count; open = @($open.Keys) }
}

$script:gpuName = Try-Read { (@(Cim Win32_VideoController | ForEach-Object { $_.Name }) -join ' + ') }
Send @{ machine = (Read-Machine) }
$i = 0
while ($true) {
  if ($ParentId -and -not (Get-Process -Id $ParentId -ErrorAction SilentlyContinue)) { break }
  $sw = [Diagnostics.Stopwatch]::StartNew()
  if ($i % 5 -eq 0) { [void](Try-Read { Read-Wifi }) }
  if ($i % 150 -eq 0) { Read-BatteryStatic }
  $o = @{}
  $o.cpuMhz = Try-Read { Read-Mhz }
  $o.temp = Try-Read { Read-Temp }
  $o.battery = Try-Read { Read-Battery }
  $o.net = Try-Read { Read-Net }
  $d = Try-Read { Cim Win32_PerfFormattedData_PerfDisk_PhysicalDisk 'root/cimv2' "Name='_Total'" }
  if ($d) { $o.disk = @{ read = $d.DiskReadBytesPersec; write = $d.DiskWriteBytesPersec; busy = [math]::Max(0, 100 - [int]$d.PercentIdleTime) } }
  $pr = Try-Read { Read-Procs }
  if ($pr) { foreach ($k in $pr.Keys) { $o[$k] = $pr[$k] } }
  Send $o
  if ($i % 2 -eq 0) { $g = Try-Read { Read-Gpu ($null -eq $o.battery -or $o.battery.plugged) }; Send @{ gpus = @($g) } }
  if ($i % 10 -eq 0) {
    Send @{
      drives = @(Try-Read { Cim Win32_LogicalDisk 'root/cimv2' 'DriveType=3' | ForEach-Object { @{ name = $_.DeviceID; label = "$($_.VolumeName)"; size = $_.Size; free = $_.FreeSpace } } })
      brightness = Try-Read { (Cim WmiMonitorBrightness 'root/wmi' | Select-Object -First 1).CurrentBrightness }
    }
  }
  if ($i -eq 0) { Send @{ disks = @(Try-Read { Get-PhysicalDisk | ForEach-Object { @{ name = $_.FriendlyName; type = "$($_.MediaType)"; health = "$($_.HealthStatus)" } } }) } }
  $i++
  if ($Rounds -and $i -ge $Rounds) { break }
  Start-Sleep -Milliseconds ([math]::Max(300, 2000 - $sw.ElapsedMilliseconds))
}
