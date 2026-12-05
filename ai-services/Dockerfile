# 1 image chung cho ca 5 service Python (forecasting/stock-risk/anomaly-detection/chatbot/reports) -
# cung bo thu vien, chi khac thu muc chay. docker-compose chon service bang working_dir + lenh
# uvicorn (xem deploy/docker-compose.prod.yml). Giu nguyen cau truc thu muc vi cac db.py tu them
# thu muc cha vao sys.path de import common/auth_scope.py.
FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TZ=Asia/Ho_Chi_Minh
WORKDIR /srv/ai-services
COPY requirements-all.txt .
RUN pip install --no-cache-dir -r requirements-all.txt
COPY . .
