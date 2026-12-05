import axios from 'axios';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { getToken, getTenant } from './tokenStorage';

const BACKEND_PORT = 8080;

// APK cai rieng (LDPlayer/dien thoai) KHONG co Expo dev server -> khong biet IP backend. Lay link
// backend hien tai (Cloudflare Tunnel, doi moi lan bat lai) tu file nay tren Vercel - scripts
// start-all.ps1 / deploy-vercel.sh deploy lai Vercel moi khi tunnel doi, Vite build tu sinh file
// runtime-config.json tu VITE_API_BASE_URL (xem frontend/vite.config.js). Nho vay APK chi build 1 lan.
const RUNTIME_CONFIG_URL = 'https://erpqlkho.vercel.app/runtime-config.json';

// Tu nhan dien IP may chay backend, KHONG can sua .env moi lan doi mang Wi-Fi (truong/nha...).
// - Web preview: lay thang hostname tu URL dang mo (dung ca khi mo bang IP LAN tu dien thoai khac).
// - App chay qua Expo Go/dev server: Constants.expoConfig.hostUri la "LAN_IP:metroPort" Expo tu dien
//   ra moi lan chay "npx expo start" - luon khop dung IP hien tai cua may, bat ke mang nao.
// - APK doc lap (khong co hostUri): tam dung localhost, roi initBaseUrl() thay bang link tu Vercel.
// EXPO_PUBLIC_API_URL trong .env (neu co) van duoc uu tien - dung khi muon tro toi backend khac
// (vd da trien khai that), chi mat tac dung khi de trong.
function resolveDevBaseUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `http://${window.location.hostname}:${BACKEND_PORT}`;
  }

  const hostUri = Constants.expoConfig?.hostUri;
  const lanIp = hostUri?.split(':')?.[0];
  if (lanIp) return `http://${lanIp}:${BACKEND_PORT}`;

  return null;
}

const devBaseUrl = resolveDevBaseUrl();
let baseUrl = devBaseUrl || `http://localhost:${BACKEND_PORT}`;

export function getBaseUrl() {
  return baseUrl;
}

export const apiClient = axios.create({ baseURL: baseUrl });

// Goi 1 lan luc mo app (truoc khi hien man hinh dang nhap - xem app/_layout.js). Chi APK doc lap
// moi can; dev/web giu nguyen cach cu. Loi mang -> giu localhost, man hinh se bao khong ket noi duoc.
export async function initBaseUrl() {
  if (devBaseUrl) return baseUrl;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${RUNTIME_CONFIG_URL}?t=${Date.now()}`, { signal: controller.signal });
    clearTimeout(timer);
    const cfg = await res.json();
    if (cfg?.apiBaseUrl) {
      baseUrl = cfg.apiBaseUrl.replace(/\/+$/, '');
      apiClient.defaults.baseURL = baseUrl;
    }
  } catch {
    // bo qua - xem comment tren
  }
  return baseUrl;
}

apiClient.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const tenant = await getTenant();
  if (tenant) {
    config.headers['X-Tenant'] = tenant;
  }
  return config;
});

// Backend luon tra ve {success, message, data} (xem ApiResponse) - loi cung vay (success=false).
// Lay thang message tieng Viet co san de hien thi, khong can tu dung message khac.
export function errorMessage(error) {
  if (error.response?.data?.message) return error.response.data.message;
  // Khong co response = khong toi duoc backend (sai IP, may chu chua bat, tunnel da doi link...).
  if (error.request && !error.response) return `Khong ket noi duoc may chu ${baseUrl}`;
  return error.message || 'Loi khong xac dinh, kiem tra lai ket noi mang';
}
