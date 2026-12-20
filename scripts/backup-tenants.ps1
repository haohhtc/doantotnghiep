# Sao luu TUNG cong ty (tenant) rieng le: database Web (WEB_*), kho du lieu (DWH_*) va chinh SAAS.
# Danh sach cong ty lay tu SAAS.tenant nen them cong ty moi la tu duoc sao luu, khong sua script.
# Moi database 1 tep .sql.gz -> khoi phuc rieng 1 cong ty khong anh huong cong ty khac (xem restore-tenant.ps1).
# Ket qua tung tep ghi vao SAAS.backup_log.
#
# Chay tay:      powershell -ExecutionPolicy Bypass -File scripts\backup-tenants.ps1
# Doi thu muc:   ... -Dir "E:\sao-luu"   (nen la O DIA KHAC / dam may, KHONG cung o dia voi du lieu)
# Giu bao nhieu ngay: ... -KeepDays 14
# Dat lich hang dem (Windows Task Scheduler, 02:30):
#   schtasks /Create /SC DAILY /ST 02:30 /TN "ERPQLKHO-Backup" /TR "powershell -ExecutionPolicy Bypass -File D:\...\scripts\backup-tenants.ps1"
param(
    [string]$Dir = (Join-Path $env:USERPROFILE 'ERPQLKHO_backups'),
    [int]$KeepDays = 14,
    [string]$OltpContainer = 'erp-mysql-oltp',
    [string]$DwContainer = 'erp-mysql-dw',
    [string]$RootPassword = $(if ($env:MYSQL_ROOT_PASSWORD) { $env:MYSQL_ROOT_PASSWORD } else { 'root_password' })
)

$ErrorActionPreference = 'Stop'
$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$target = Join-Path $Dir $stamp
New-Item -ItemType Directory -Force $target | Out-Null

function Invoke-Mysql($container, $sql) {
    # MYSQL_PWD thay cho -p de khong in canh bao "Using a password" ra stderr.
    docker exec -e "MYSQL_PWD=$RootPassword" $container mysql -uroot -N -B -e $sql
}

function Backup-Db($container, $db, $tenantId) {
    $file = "$db.sql.gz"
    $tmp = "/tmp/$stamp-$file"
    $status = 'OK'
    $size = 0
    try {
        docker exec -e "MYSQL_PWD=$RootPassword" $container sh -c `
            "mysqldump -uroot --single-transaction --routines --triggers --set-gtid-purged=OFF $db | gzip -c > $tmp"
        if ($LASTEXITCODE -ne 0) { throw "mysqldump loi" }
        docker cp "${container}:$tmp" (Join-Path $target $file) | Out-Null
        docker exec $container rm -f $tmp | Out-Null
        $size = (Get-Item (Join-Path $target $file)).Length
        if ($size -lt 200) { throw "tep sao luu qua nho ($size byte)" }
    } catch {
        $status = 'FAILED'
        Write-Host "   !! $db : $($_.Exception.Message)" -ForegroundColor Red
    }
    $tid = if ($tenantId) { $tenantId } else { 'NULL' }
    Invoke-Mysql $OltpContainer "INSERT INTO SAAS.backup_log (tenant_id, db_name, file_name, size_bytes, status) VALUES ($tid, '$db', '$stamp/$file', $size, '$status')" | Out-Null
    $mb = [math]::Round($size / 1MB, 1)
    Write-Host ("   {0,-10} {1,8} MB  {2}" -f $db, $mb, $status) -ForegroundColor $(if ($status -eq 'OK') { 'Green' } else { 'Red' })
    return $status
}

Write-Host "Sao luu vao: $target" -ForegroundColor Cyan
$rows = Invoke-Mysql $OltpContainer "SELECT tenant_id, code, web_db, dwh_db FROM SAAS.tenant ORDER BY tenant_id"
$failed = 0
foreach ($line in $rows) {
    $p = $line -split "`t"
    Write-Host "== $($p[1]) (tenant_id=$($p[0])) =="
    if ((Backup-Db $OltpContainer $p[2] $p[0]) -ne 'OK') { $failed++ }
    if ((Backup-Db $DwContainer $p[3] $p[0]) -ne 'OK') { $failed++ }
}
Write-Host "== SAAS =="
if ((Backup-Db $OltpContainer 'SAAS' $null) -ne 'OK') { $failed++ }

# Xoa ban sao luu cu hon $KeepDays ngay (chi cac thu muc dat ten yyyyMMdd_HHmmss trong $Dir).
Get-ChildItem $Dir -Directory | Where-Object { $_.Name -match '^\d{8}_\d{6}$' -and $_.CreationTime -lt (Get-Date).AddDays(-$KeepDays) } |
    ForEach-Object { Remove-Item $_.FullName -Recurse -Force; Write-Host "   da xoa ban cu: $($_.Name)" -ForegroundColor DarkGray }

if ($failed -gt 0) { Write-Host "CO $failed database sao luu LOI" -ForegroundColor Red; exit 1 }
Write-Host "XONG - sao luu thanh cong tat ca. LUU Y: ban sao luu cung may chua du an toan, hay chep sang o/dam may khac." -ForegroundColor Green
