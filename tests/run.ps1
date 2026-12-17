# Pasa tests/index.html en Edge sin ventana y escribe el resultado. Sale con código 1 si algo falla.
#   powershell -ExecutionPolicy Bypass -File tests/run.ps1
#   powershell -ExecutionPolicy Bypass -File tests/run.ps1 -Solo "Store: crear"
# Edge se controla por su puerto de depuración porque, con --virtual-time-budget, IndexedDB no avanza
# y las pruebas de adjuntos no terminan. Usa un perfil temporal: no toca los datos de tu navegador.
param(
  [string]$Solo = '',
  [int]$Port = 9333,
  [int]$Seconds = 180
)
$ErrorActionPreference = 'Stop'
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$page = (Resolve-Path (Join-Path $PSScriptRoot 'index.html')).Path
$url = ([Uri]$page).AbsoluteUri
if ($Solo) { $url += '?solo=' + [Uri]::EscapeDataString($Solo) }
$userData = Join-Path ([IO.Path]::GetTempPath()) ('aldia-pruebas-' + [Guid]::NewGuid())

$proc = Start-Process -FilePath $edge -PassThru -ArgumentList @(
  '--headless=new', '--no-first-run', "--user-data-dir=$userData", "--remote-debugging-port=$Port", $url)
try {
  $ws = $null
  for ($i = 0; $i -lt 60 -and -not $ws; $i++) {
    Start-Sleep -Milliseconds 300
    try {
      $pages = Invoke-RestMethod "http://127.0.0.1:$Port/json" -TimeoutSec 2
      $ws = ($pages | Where-Object { $_.type -eq 'page' } | Select-Object -First 1).webSocketDebuggerUrl
    } catch { $ws = $null } # Edge aún arrancando: se reintenta
  }
  if (-not $ws) { throw 'Edge no abrió su puerto de depuración.' }
  $client = New-Object System.Net.WebSockets.ClientWebSocket
  $client.ConnectAsync([Uri]$ws, [Threading.CancellationToken]::None).Wait()
  $script:id = 0
  function Invoke-Page([string]$expression) {
    $script:id++
    $msg = @{ id = $script:id; method = 'Runtime.evaluate'; params = @{ expression = $expression; returnByValue = $true } } |
      ConvertTo-Json -Depth 5 -Compress
    $bytes = [Text.Encoding]::UTF8.GetBytes($msg)
    $client.SendAsync([ArraySegment[byte]]::new($bytes), 'Text', $true, [Threading.CancellationToken]::None).Wait()
    while ($true) {
      $buffer = New-Object byte[] 1048576
      $stream = New-Object IO.MemoryStream
      do {
        $r = $client.ReceiveAsync([ArraySegment[byte]]::new($buffer), [Threading.CancellationToken]::None).Result
        $stream.Write($buffer, 0, $r.Count)
      } while (-not $r.EndOfMessage)
      $reply = [Text.Encoding]::UTF8.GetString($stream.ToArray()) | ConvertFrom-Json
      if ($reply.id -eq $script:id) { return $reply.result.result.value }
    }
  }

  # El título pasa a «✓ N pruebas, 0 fallos» o «✗ …» al terminar.
  $deadline = (Get-Date).AddSeconds($Seconds)
  do {
    Start-Sleep -Milliseconds 500
    $title = Invoke-Page 'document.title'
  } until ($title -match 'pruebas, \d+ fallos' -or (Get-Date) -gt $deadline)

  [Console]::OutputEncoding = [Text.Encoding]::UTF8
  Write-Output (Invoke-Page "document.getElementById('resultado').innerText")
  if ($title -notmatch ', 0 fallos') {
    if ($title -notmatch 'pruebas, \d+ fallos') { Write-Output "No terminaron en $Seconds s." }
    exit 1
  }
} finally {
  Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 500
  Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" |
    Where-Object { $_.CommandLine -like "*$userData*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Remove-Item -Recurse -Force $userData -ErrorAction SilentlyContinue
}
