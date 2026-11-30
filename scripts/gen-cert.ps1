param(
    [string]$Ip = ""
)

$ErrorActionPreference = "Stop"
$openssl = "C:\Program Files\Git\usr\bin\openssl.exe"
if (-not (Test-Path $openssl)) {
    $cmd = Get-Command openssl -ErrorAction SilentlyContinue
    if ($cmd) { $openssl = $cmd.Source } else { throw "OpenSSL не найден. Установите Git for Windows." }
}

if (-not $Ip) {
    $candidate = Get-NetIPAddress -AddressFamily IPv4 |
        Where-Object {
            $_.IPAddress -notlike "127.*" -and
            $_.IPAddress -notlike "169.254.*" -and
            $_.IPAddress -notlike "172.17.*" -and
            $_.IPAddress -notlike "172.18.*" -and
            $_.InterfaceAlias -notlike "*vEthernet*" -and
            $_.InterfaceAlias -notlike "*Loopback*"
        } |
        Sort-Object -Property @{ Expression = { $_.InterfaceAlias -like "*Беспровод*" }; Descending = $true } |
        Select-Object -First 1 -ExpandProperty IPAddress
    if (-not $candidate) { throw "Не удалось определить IP. Укажите: npm run cert -- -Ip 192.168.1.10" }
    $Ip = $candidate
}

$certDir = Join-Path $PSScriptRoot "..\certs"
New-Item -ItemType Directory -Force -Path $certDir | Out-Null
$key = Join-Path $certDir "laptop-key.pem"
$cert = Join-Path $certDir "laptop.pem"

& $openssl req -x509 -newkey rsa:2048 -sha256 -days 825 -nodes `
    -keyout $key -out $cert `
    -subj "/CN=$Ip" `
    -addext "subjectAltName=IP:$Ip,IP:127.0.0.1,DNS:localhost"

Write-Host ""
Write-Host "Сертификат создан:"
Write-Host "  $cert"
Write-Host "  $key"
Write-Host "IP в сертификате: $Ip"
Write-Host ""
Write-Host "Теперь: npm run build; npm run serve:https"
Write-Host "На телефоне откройте https://${Ip}:8443 и примите предупреждение самоподписанного сертификата."
