param(
    [string]$Project = $(if (Test-Path (Join-Path $PSScriptRoot 'artisan')) { $PSScriptRoot } else { Join-Path $PSScriptRoot 'flipplay-api' }),
    [string]$Mysql = '',
    [string]$Php = ''
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path (Join-Path $Project 'artisan'))) {
    throw "Project Laravel tidak ditemukan di '$Project'."
}

if (-not $Mysql) {
    $Mysql = (Get-Command mysql.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source)
}
if (-not $Mysql) {
    $Mysql = Get-ChildItem 'C:\laragon\bin\mysql' -Recurse -Filter mysql.exe -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $Mysql) {
    throw 'mysql.exe tidak ditemukan. Jalankan script dari Laragon atau tambahkan MySQL ke PATH.'
}

if (-not $Php) {
    $Php = (Get-Command php.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source)
}
if (-not $Php) {
    $Php = Get-ChildItem 'C:\laragon\bin\php' -Recurse -Filter php.exe -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $Php) {
    throw 'php.exe tidak ditemukan. Tambahkan PHP Laragon ke PATH.'
}

$sql = Join-Path $Project 'database\setup_laragon.sql'
if (-not (Test-Path $sql)) {
    throw "File SQL tidak ditemukan: $sql"
}

Write-Host 'Membuat database, user, dan grant Laragon...' -ForegroundColor Cyan
Get-Content $sql -Raw | & $Mysql -u root
if ($LASTEXITCODE -ne 0) {
    throw 'Gagal menjalankan setup SQL. Pastikan MySQL Laragon berjalan dan root dapat login tanpa password.'
}

$envPath = Join-Path $Project '.env'
if (-not (Test-Path $envPath)) {
    Copy-Item (Join-Path $Project '.env.example') $envPath
}

$content = Get-Content $envPath -Raw
$content = $content -replace '(?m)^DB_CONNECTION=.*$', 'DB_CONNECTION=mysql'
$content = $content -replace '(?m)^DB_HOST=.*$', 'DB_HOST=127.0.0.1'
$content = $content -replace '(?m)^DB_PORT=.*$', 'DB_PORT=3306'
$content = $content -replace '(?m)^DB_DATABASE=.*$', 'DB_DATABASE=demomodul5'
$content = $content -replace '(?m)^DB_USERNAME=.*$', 'DB_USERNAME=root'
$content = $content -replace '(?m)^DB_PASSWORD=.*$', 'DB_PASSWORD='
if ($content -notmatch '(?m)^JWT_BLACKLIST_ENABLED=') {
    $content = $content.TrimEnd() + "`r`nJWT_BLACKLIST_ENABLED=true`r`n"
}
Set-Content $envPath $content -NoNewline

Push-Location $Project
try {
    & $Php artisan config:clear
    if ($LASTEXITCODE -ne 0) { throw 'php artisan config:clear gagal.' }
    & $Php artisan migrate --seed --force
    if ($LASTEXITCODE -ne 0) { throw 'php artisan migrate --seed gagal.' }
} finally {
    Pop-Location
}

Write-Host 'Database Laragon siap: demomodul5 (root).' -ForegroundColor Green
Write-Host 'Jalankan server dengan: php artisan serve --host=127.0.0.1 --port=8000'
