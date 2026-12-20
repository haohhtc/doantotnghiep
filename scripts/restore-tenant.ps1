# Khoi phuc RIENG 1 cong ty tu ban sao luu cua backup-tenants.ps1 - khong dong toi cong ty khac.
#
# Mac dinh AN TOAN: nap vao database MOI co duoi _RESTORE (vd WEB_ACE_RESTORE) de doi chieu, KHONG ghi de.
#   powershell -ExecutionPolicy Bypass -File scripts\restore-tenant.ps1 -Code ACE -BackupDir "C:\...\ERPQLKHO_backups\20261220_103000"
# Khoi phuc DE LEN database that (xoa du lieu hien tai cua cong ty do!) - bat buoc them -InPlace -Force:
#   ... -Code ACE -BackupDir "..." -InPlace -Force
param(
    [Parameter(Mandatory = $true)][string]$Code,
    [Parameter(Mandatory = $true)][string]$BackupDir,
    [switch]$InPlace,
    [switch]$Force,
    [string]$OltpContainer = 'erp-mysql-oltp',
    [string]$DwContainer = 'erp-mysql-dw',
    [string]$RootPassword = $(if ($env:MYSQL_ROOT_PASSWORD) { $env:MYSQL_ROOT_PASSWORD } else { 'root_password' })
)

$ErrorActionPreference = 'Stop'
$Code = $Code.ToUpper()
if ($InPlace -and -not $Force) { throw "Khoi phuc de len du lieu that phai di kem -Force (se XOA du lieu hien tai cua $Code)." }

function Restore-Db($container, $db) {
    $file = Join-Path $BackupDir "$db.sql.gz"
    if (-not (Test-Path $file)) { throw "Khong thay tep sao luu: $file" }
    $dest = if ($InPlace) { $db } else { "${db}_RESTORE" }
    $tmp = "/tmp/restore-$db.sql.gz"
    docker cp $file "${container}:$tmp" | Out-Null
    docker exec -e "MYSQL_PWD=$RootPassword" $container mysql -uroot -e "DROP DATABASE IF EXISTS ``$dest``; CREATE DATABASE ``$dest`` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
    docker exec -e "MYSQL_PWD=$RootPassword" $container sh -c "gzip -dc $tmp | mysql -uroot $dest"
    if ($LASTEXITCODE -ne 0) { throw "Nap du lieu vao $dest loi" }
    docker exec $container rm -f $tmp | Out-Null
    $n = docker exec -e "MYSQL_PWD=$RootPassword" $container mysql -uroot -N -B -e "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='$dest'"
    Write-Host "   $db -> $dest : $n bang" -ForegroundColor Green
}

Write-Host "Khoi phuc cong ty $Code tu $BackupDir ($(if ($InPlace) { 'DE LEN database that' } else { 'vao database _RESTORE' }))" -ForegroundColor Cyan
Restore-Db $OltpContainer "WEB_$Code"
Restore-Db $DwContainer "DWH_$Code"
if ($InPlace) { Write-Host "Da ghi de. Khoi dong lai backend de cac ket noi lam moi." -ForegroundColor Yellow }
