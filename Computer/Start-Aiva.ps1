param(
    [ValidateRange(1, 65535)] [int]$Port = 8765,
    [switch]$LocalOnly
)

$ErrorActionPreference = 'Stop'
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $python)) { $python = (Get-Command python -CommandType Application).Source }
$ca = '-'

if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    throw "Port $Port is already in use. Close the existing agent or choose another port."
}
if (-not $LocalOnly) {
    Push-Location $PSScriptRoot
    try {
        $address = & $python -c 'from aiva_control.network import preferred_local_address; print(preferred_local_address() or str())'
        if ($LASTEXITCODE -ne 0 -or -not $address) { throw 'No usable local IP address was found.' }
        $tlsDirectory = & $python -c 'from aiva_control.config import Settings; print((Settings.from_env().data_dir / ''tls'').resolve())'
        if ($LASTEXITCODE -ne 0 -or -not $tlsDirectory) { throw 'Could not resolve the AIVA TLS directory.' }
    } finally {
        Pop-Location
    }
    $adapter = Get-NetIPAddress -AddressFamily IPv4 -IPAddress $address | Select-Object -First 1
    $profile = Get-NetConnectionProfile -InterfaceIndex $adapter.InterfaceIndex -ErrorAction SilentlyContinue
    if ($profile.NetworkCategory -ne 'Private') {
        throw "The network for $address is not marked Private. Use a trusted Private network before starting LAN mode."
    }
    $cert = Join-Path $tlsDirectory 'server.pem'
    $key = Join-Path $tlsDirectory 'server.key'
    $ca = Join-Path $tlsDirectory 'local-ca.pem'
    $requiredTlsFiles = @($cert, $key, $ca)
    $missingTlsFiles = @($requiredTlsFiles | Where-Object { -not (Test-Path -LiteralPath $_ -PathType Leaf) })
    if ($missingTlsFiles.Count -gt 0) {
        $tlsFileNames = @('server.pem', 'server.key', 'local-ca.pem', 'local-ca.key')
        $presentTlsFiles = @($tlsFileNames | Where-Object {
            Test-Path -LiteralPath (Join-Path $tlsDirectory $_) -PathType Leaf
        })
        $presentText = if ($presentTlsFiles.Count) { $presentTlsFiles -join ', ' } else { 'none' }
        $missingText = ($missingTlsFiles | ForEach-Object { Split-Path -Leaf $_ }) -join ', '
        throw "TLS files are incomplete in '$tlsDirectory'. Missing: $missingText. Found: $presentText. Check AIVA_DATA_DIR. Do not delete or move any .key file; the certificate generator refuses to overwrite partial TLS sets."
    }
    $checkAddress = @'
import ipaddress, sys
from pathlib import Path
from cryptography import x509
certificate = x509.load_pem_x509_certificate(Path(sys.argv[1]).read_bytes())
names = certificate.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
sys.exit(ipaddress.ip_address(sys.argv[2]) not in names.get_values_for_type(x509.IPAddress))
'@
    & $python -c $checkAddress $cert $address
    if ($LASTEXITCODE -ne 0) { throw 'Server certificate does not cover the current address or is unreadable. Check the TLS files and run python -m aiva_control --refresh-server-cert.' }
}

$arguments = @('-m', 'aiva_control', '--port', $Port)
$scheme = 'http'
if ($LocalOnly) {
    $arguments += @('--host', '127.0.0.1')
    if ($env:AIVA_TLS_CERT -and $env:AIVA_TLS_KEY) {
        throw 'Clear the AIVA_TLS_CERT and AIVA_TLS_KEY overrides before using -LocalOnly.'
    }
} else {
    $scheme = 'https'
    $arguments += @('--lan', '--cert', ('"{0}"' -f $cert), '--key', ('"{0}"' -f $key))
}
$url = "${scheme}://127.0.0.1:$Port"
$probe = @'
import json, ssl, sys, urllib.request
url, ca = sys.argv[1:]
handlers = [urllib.request.ProxyHandler({})]
if url.startswith('https:'):
    handlers.append(urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=ca)))
try:
    with urllib.request.build_opener(*handlers).open(url, timeout=2) as response:
        sys.exit(json.load(response).get('service') != 'aiva-control-agent')
except (OSError, ValueError):
    sys.exit(1)
'@
$agent = Start-Process -FilePath $python -ArgumentList $arguments -WorkingDirectory $PSScriptRoot -NoNewWindow -PassThru
try {
    $ready = $false
    for ($i = 0; $i -lt 40; $i++) {
        if ($agent.HasExited) { throw "AIVA exited before startup completed (exit $($agent.ExitCode))." }
        & $python -c $probe "$url/api/v1/health" $ca
        if ($LASTEXITCODE -eq 0) {
            $ready = $true
            break
        }
        Start-Sleep -Milliseconds 250
    }
    if (-not $ready) { throw 'AIVA did not pass its startup check. Review the agent output and certificate setup.' }
    Start-Process "$url/host"
    Write-Host 'The local monitor is open. Keep this terminal running; Ctrl+C stops the agent.'
    $agent.WaitForExit()
} finally {
    if (-not $agent.HasExited) { Stop-Process -Id $agent.Id }
}
