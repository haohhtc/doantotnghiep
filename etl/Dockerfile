# ETL: day du lieu moi tu WEB_<ma> (OLTP) sang DWH_<ma> (Data Warehouse) cho AI/bao cao doc.
# Khong chay thuong truc - goi khi can:  docker compose ... run --rm etl python run_etl.py --all
FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 TZ=Asia/Ho_Chi_Minh
WORKDIR /srv/etl
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["python", "run_etl.py", "--all"]
