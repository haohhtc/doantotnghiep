# Triển khai ERPQLKHO lên Oracle Cloud (Always Free)

Toàn bộ hệ thống chạy bằng Docker trên **1 máy ảo**. Gồm: 2 MySQL, Backend Spring Boot, 4 AI service, Report API và Nginx (frontend + cổng vào duy nhất).
Ra Internet chỉ mở **cổng 80**, sau này thêm 443 khi có HTTPS.

```
Internet ──80──> frontend (Nginx) ──/api, /ws──────> backend:8080 ──> mysql-oltp (WEB_ORN/ACE/BEL)
                                  ──/api/forecast…─> ai-*:8001-8005 ──> mysql-dw (DWH_ORN/ACE/BEL)
```

## Phần 1. Tạo máy ảo (làm trên web Oracle)

1. Đăng ký tại https://www.oracle.com/cloud/free/. Cần thẻ Visa/Mastercard để xác minh. Chọn **Home Region** gần nhất, ví dụ *Singapore*. Region **không đổi được** về sau.
2. Vào **Compute → Instances → Create instance**:
   - **Image:** Canonical **Ubuntu 22.04** (hoặc 24.04).
   - **Shape:** *Change shape* → **Ampere** → `VM.Standard.A1.Flex`, chọn **4 OCPU, 24 GB RAM**. Đây là mức tối đa vẫn miễn phí. Nếu báo *Out of capacity*, thử 2 OCPU/12 GB hoặc thử lại sau.
   - **Networking:** để mặc định, nhớ bật *Assign a public IPv4 address*.
   - **SSH keys:** chọn *Generate a key pair for me* rồi **tải cả 2 file key về** và cất kỹ. Mất key là không vào được máy.
3. Bấm **Create** và chờ trạng thái **Running**. Ghi lại **Public IP address**.
4. **Mở cổng 80/443**. Phải làm cả 2 lớp:
   - Trên web: Instance → *Subnet* → *Security List* (Default) → **Add Ingress Rules**: Source `0.0.0.0/0`, TCP, Destination port `80,443`.
   - Trong máy: xem Phần 2, bước 2.

## Phần 2. Cài đặt trên máy ảo

```bash
# 1. SSH vào máy (chạy trên laptop, thay đường dẫn key và IP)
ssh -i ~/Downloads/ssh-key.key ubuntu@<PUBLIC_IP>

# 2. Mở cổng 80/443 trong tường lửa của Ubuntu image Oracle (mặc định chặn)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

# 3. Cài Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu && newgrp docker
```

## Phần 3. Đưa code và dữ liệu lên

Trên **laptop**:

```bash
bash scripts/export-data.sh          # tạo deploy/data/oltp.sql.gz + dw.sql.gz từ MySQL dev
```

Đưa code lên máy ảo bằng **một trong hai cách**:
- `git clone` repo trên máy ảo, rồi chép riêng thư mục `deploy/data/`:
  `scp -i <key> -r deploy/data ubuntu@<IP>:~/ERPQLKHO/deploy/`
- Hoặc chép cả thư mục bằng `scp -r`, bỏ `node_modules` và `target`.

## Phần 4. Chạy hệ thống

Trên **máy ảo**:

```bash
cd ~/ERPQLKHO/deploy
cp .env.example .env
nano .env        # đổi mật khẩu + JWT_SECRET (tạo bằng: openssl rand -base64 48), FRONTEND_PORT=80

docker compose -f docker-compose.prod.yml up -d --build      # lần đầu build ~5-10 phút
docker compose -f docker-compose.prod.yml ps                 # tất cả phải "running"/"healthy"
```

Mở `http://<PUBLIC_IP>` để đăng nhập (mã công ty ORN/ACE).

## Vận hành

| Việc | Lệnh (trong `deploy/`) |
|---|---|
| Xem log backend | `docker compose -f docker-compose.prod.yml logs -f backend` |
| Cập nhật code mới | `git pull && docker compose -f docker-compose.prod.yml up -d --build` |
| Đẩy dữ liệu mới sang Data Warehouse (cho AI/báo cáo) | `docker compose -f docker-compose.prod.yml --profile tools run --rm etl` |
| Tự chạy ETL mỗi giờ | `crontab -e` rồi thêm dòng: `0 * * * * cd ~/ERPQLKHO/deploy && docker compose -f docker-compose.prod.yml --profile tools run --rm etl >> ~/etl.log 2>&1` |
| Dừng toàn bộ | `docker compose -f docker-compose.prod.yml down` (dữ liệu vẫn giữ trong volume) |
| Nạp lại dữ liệu từ đầu (**XÓA dữ liệu trên server**) | `docker compose -f docker-compose.prod.yml down -v` rồi `up -d` |

> File dump trong `deploy/data/` chỉ được nạp **lần đầu**, khi volume MySQL còn trống. Về sau dữ liệu sống trong volume, `up`/`down` không mất dữ liệu (trừ khi dùng `down -v`).

## App mobile (APK)

Trong `mobile/.env` đặt `EXPO_PUBLIC_API_URL=http://<PUBLIC_IP>` (hoặc `https://<domain>` khi có HTTPS), rồi build APK.
Lưu ý: bản APK release của Android **chặn HTTP thường**. Cần HTTPS (tên miền + chứng chỉ) hoặc bật cho phép cleartext khi build. Xử lý ở bước làm APK.
