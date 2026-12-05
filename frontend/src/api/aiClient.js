import axios from 'axios';
import { attachTenantHeader } from '../state/tenantStore';

// AI-01/02/03 (ai-services/forecasting, stock-risk, anomaly-detection) - service Python rieng,
// goi TRUC TIEP tu Frontend (khong qua Backend Spring Boot), giong het cach lam voi Chatbot/
// Reports - xem docs/05-api-contract/api-endpoints.md muc "AI Services [BE2]".
// Moi request gui kem JWT: service tu kiem chu ky va ep pham vi chi nhanh - adminNPP_xx chi nhan
// ket qua AI cua chinh NPP minh (xem ai-services/common/auth_scope.py).
export function attachAuthHeader(client) {
  client.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });
  return client;
}

const forecastingClient = attachAuthHeader(attachTenantHeader(axios.create({
  baseURL: import.meta.env.VITE_FORECASTING_API_URL || 'http://localhost:8001',
  timeout: 15000,
})));
const stockRiskClient = attachAuthHeader(attachTenantHeader(axios.create({
  baseURL: import.meta.env.VITE_STOCK_RISK_API_URL || 'http://localhost:8002',
  timeout: 20000,
})));
const anomalyClient = attachAuthHeader(attachTenantHeader(axios.create({
  baseURL: import.meta.env.VITE_ANOMALY_API_URL || 'http://localhost:8003',
  timeout: 15000,
})));

// Ma chi nhanh dung cho AI tu chi nhanh dang chon o Header: HO (Tru so chinh) khong co kho/so lieu
// rieng -> AI phan tich TOAN Cong ty (chi tai khoan cap HO moi chon duoc HO).
export function aiBranchCode(branch) {
  if (!branch || branch.isHo) return undefined;
  return branch.code;
}

export async function fetchForecast(productId, horizonDays = 7, branchCode) {
  const body = { productId, horizonDays };
  if (branchCode) body.branchCode = branchCode;
  const { data } = await forecastingClient.post('/forecast', body);
  return data;
}

export async function fetchStockRisk(warehouseId, branchCode) {
  const params = {};
  if (warehouseId) params.warehouseId = warehouseId;
  else if (branchCode) params.branchCode = branchCode;
  const { data } = await stockRiskClient.get('/stock-risk', { params });
  return data;
}

export async function fetchAnomalies(from, to, branchCode) {
  const params = { from, to };
  if (branchCode) params.branchCode = branchCode;
  const { data } = await anomalyClient.get('/anomalies', { params });
  return data;
}
