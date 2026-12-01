[CmdletBinding()]
param(
    [string]$EnvFile = (Join-Path $PSScriptRoot "..\.env.dev"),
    [switch]$NoRestart
)

$ErrorActionPreference = "Stop"
$envPath = [System.IO.Path]::GetFullPath($EnvFile)

if (-not (Test-Path -LiteralPath $envPath)) {
    throw "Arquivo de ambiente nao encontrado: $envPath"
}

$content = [System.IO.File]::ReadAllText($envPath)
if ($content -notmatch '(?m)^DRAKE_API_BASE_URL=https://hmg\.drake\.bz/?\s*$') {
    throw "Operacao recusada: DRAKE_API_BASE_URL nao aponta para https://hmg.drake.bz"
}

$token = $env:DRAKE_HMG_API_KEY
if ([string]::IsNullOrWhiteSpace($token)) {
    $secureToken = Read-Host "Novo token da API Drake HMG" -AsSecureString
    $token = [System.Net.NetworkCredential]::new("", $secureToken).Password
}

$token = ($token -replace '^(?i)Bearer\s+', '').Trim()
if ($token.Length -lt 32 -or $token -match '\s') {
    throw "Token invalido: informe somente o valor, sem o prefixo Bearer e sem espacos"
}

$escapedToken = $token.Replace('$', '$$')
if ($content -match '(?m)^DRAKE_API_KEY=.*$') {
    $updated = [regex]::Replace(
        $content,
        '(?m)^DRAKE_API_KEY=.*$',
        "DRAKE_API_KEY=$escapedToken",
        1
    )
} else {
    $updated = $content.TrimEnd() + [Environment]::NewLine + "DRAKE_API_KEY=$escapedToken" + [Environment]::NewLine
}

$tempPath = "$envPath.tmp"
[System.IO.File]::WriteAllText($tempPath, $updated, [System.Text.UTF8Encoding]::new($false))
Move-Item -LiteralPath $tempPath -Destination $envPath -Force

$fingerprintBytes = [System.Security.Cryptography.SHA256]::HashData(
    [System.Text.Encoding]::UTF8.GetBytes($token)
)
$fingerprint = ([BitConverter]::ToString($fingerprintBytes) -replace '-', '').Substring(0, 12).ToLowerInvariant()
Write-Host "Token HMG atualizado no .env.dev (fingerprint: $fingerprint)."

if ($NoRestart) {
    Write-Host "Container nao reiniciado por solicitacao."
    exit 0
}

$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
docker compose -f (Join-Path $projectRoot "docker-compose.dev.yml") up -d --force-recreate app-dev
if ($LASTEXITCODE -ne 0) {
    throw "Falha ao recriar o container app-dev"
}

Write-Host "Container app-dev recriado com a nova credencial."
