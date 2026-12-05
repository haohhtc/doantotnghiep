# Frontend React/Vite - build ra file tinh roi phuc vu bang Nginx. Nginx dong thoi la cong vao duy
# nhat (cong 80): chuyen /api, /ws ve Backend va /api/forecast... ve cac AI service - y het proxy
# cua Vite luc dev (xem vite.config.js), nen frontend goi duong dan tuong doi /api nhu luc dev.
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV VITE_API_BASE_URL=/api \
    VITE_REPORTS_API_URL=/api \
    VITE_REPORTS_URL=/api \
    VITE_FORECASTING_API_URL=/api \
    VITE_STOCK_RISK_API_URL=/api \
    VITE_ANOMALY_API_URL=/api \
    VITE_CHATBOT_API_URL=/api
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
