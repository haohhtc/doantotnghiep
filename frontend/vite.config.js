import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Microservice: MOI request /api, /ws di qua API Gateway (api-gateway, cong 8000). Gateway kiem JWT o
// bien, gan X-Request-Id, tra Service Registry (Eureka) de chuyen toi Backend hoac dung AI service
// (bang dinh tuyen: api-gateway/src/main/resources/application.yml).
// Qua Cloudflare Tunnel van chi can mo 1 cong 5173 - may khac khong goi nham localhost cua chinh ho.
//
// Chay KHONG co Gateway (chi bat le Backend/AI luc dev):  API_GATEWAY_URL=off npm run dev
// -> dung bang proxy truc tiep tung service (DIRECT_PROXY) nhu truoc day.
const GATEWAY = process.env.API_GATEWAY_URL || 'http://localhost:8000';

const GATEWAY_PROXY = {
  '/api': { target: GATEWAY, changeOrigin: true },
  '/ws': { target: GATEWAY, changeOrigin: true, ws: true },
};

const stripApi = (path) => path.replace(/^\/api/, '');
const DIRECT_PROXY = {
  '/api/reports': { target: 'http://localhost:8005', rewrite: stripApi, changeOrigin: true },
  '/api/forecast': { target: 'http://localhost:8001', rewrite: stripApi, changeOrigin: true },
  '/api/stock-risk': { target: 'http://localhost:8002', rewrite: stripApi, changeOrigin: true },
  '/api/anomalies': { target: 'http://localhost:8003', rewrite: stripApi, changeOrigin: true },
  '/api/chat': { target: 'http://localhost:8004', rewrite: stripApi, changeOrigin: true },
  '/api/suggestions': { target: 'http://localhost:8004', rewrite: stripApi, changeOrigin: true },
  // Backend - PHAI dat SAU cac /api/... o tren (Vite lay muc khop dau tien).
  '/api': { target: 'http://localhost:8080', changeOrigin: true },
  '/ws': { target: 'http://localhost:8080', changeOrigin: true, ws: true },
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    allowedHosts: ['.trycloudflare.com'],
    proxy: GATEWAY === 'off' ? DIRECT_PROXY : GATEWAY_PROXY,
  },
  // sockjs-client (dung cho Realtime WebSocket - xem pages/inventory/Inventories/index.jsx) doc
  // bien "global" cua Node.js, khong co san o trinh duyet. Vite (khac Webpack) khong tu polyfill,
  // thieu dong nay se lam ca trang trang/den vi loi JS xay ra truoc khi React kip render.
  define: {
    global: 'globalThis',
  },
});
