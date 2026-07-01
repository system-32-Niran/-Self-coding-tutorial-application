$ErrorActionPreference = "SilentlyContinue"

$ports = @(5173, 8787)

foreach ($port in $ports) {
  $lines = netstat -ano | Select-String -Pattern ":$port\s+"
  foreach ($line in $lines) {
    $parts = ($line.ToString() -split "\s+") | Where-Object { $_ }
    $pidValue = $parts[-1]
    if ($pidValue -match "^\d+$") {
      Stop-Process -Id ([int]$pidValue) -Force
      Write-Output "Stopped process $pidValue on port $port"
    }
  }
}
