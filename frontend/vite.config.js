import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Cho phep mo qua Cloudflare Tunnel (quick tunnel, link doi moi moi lan chay lai cloudflared) -
    // Vite mac dinh chan request co Host header la domain la (chi cho localhost/127.0.0.1). Dau
    // "." cho phep khop MOI subdomain *.trycloudflare.com, khong can sua lai moi lan doi link.
    allowedHosts: ['.trycloudflare.com'],
  },
  // sockjs-client (dung cho Realtime WebSocket - xem pages/inventory/Inventories/index.jsx) doc
  // bien "global" cua Node.js, khong co san o trinh duyet. Vite (khac Webpack) khong tu polyfill,
  // thieu dong nay se lam ca trang trang/den vi loi JS xay ra truoc khi React kip render.
  define: {
    global: 'globalThis',
  },
});
