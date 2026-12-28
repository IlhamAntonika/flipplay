$ErrorActionPreference = 'Stop'

$Project = $PSScriptRoot
$MysqlExe = 'C:\laragon\bin\mysql\mysql-8.0.30-winx64\bin\mysqld.exe'
$MysqlIni = 'C:\laragon\bin\mysql\mysql-8.0.30-winx64\my.ini'

function Test-Port([int]$Port) {
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $client.Connect('127.0.0.1', $Port)
        $client.Close()
        return $true
    } catch {
        return $false
    }
}

if (-not (Test-Port 3306)) {
    if (Test-Path $MysqlExe) {
        Write-Host 'Menyalakan MySQL Laragon...' -ForegroundColor Cyan
        Start-Process -FilePath $MysqlExe -ArgumentList "--defaults-file=`"$MysqlIni`"" -WindowStyle Hidden
        for ($i = 0; $i -lt 30; $i++) {
            if (Test-Port 3306) { break }
            Start-Sleep -Seconds 1
        }
    }
}

if (-not (Test-Port 3306)) {
    throw 'MySQL belum jalan. Buka Laragon lalu klik Start All, atau cek instalasi MySQL Laragon.'
}

Write-Host 'MySQL siap di 127.0.0.1:3306.' -ForegroundColor Green

$Php = (Get-Command php.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source)
if (-not $Php) {
    $Php = Get-ChildItem 'C:\laragon\bin\php' -Recurse -Filter php.exe -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $Php) {
    throw 'php.exe tidak ditemukan. Tambahkan PHP Laragon ke PATH.'
}

Push-Location $Project
try {
    & $Php artisan config:clear
    Write-Host 'Server jalan di http://127.0.0.1:8000 (Ctrl+C untuk berhenti).' -ForegroundColor Green
    & $Php artisan serve --host=127.0.0.1 --port=8000
} finally {
    Pop-Location
}
