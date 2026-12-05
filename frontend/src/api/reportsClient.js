import axios from 'axios';
import { attachTenantHeader, getTenantCode } from '../state/tenantStore';

// Header bat buoc cho service Bao cao: X-Tenant (DWH cua Cong ty nao) + JWT (service tu kiem chu ky
// va loc du lieu theo chi nhanh duoc gan - adminNPP_xx chi thay so lieu NPP minh, xem
// ai-services/reports/main.py branch_scope). Dung cho cac trang goi fetch() truc tiep.
export function reportHeaders() {
  const headers = {};
  const tenant = getTenantCode();
  const token = localStorage.getItem('token');
  if (tenant) headers['X-Tenant'] = tenant;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

const reportsClient = attachTenantHeader(axios.create({
  baseURL: import.meta.env.VITE_REPORTS_API_URL || 'http://localhost:8005',
  timeout: 15000,
}));
reportsClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export async function fetchSalesReport() {
  const { data } = await reportsClient.get('/reports/sales');
  return data;
}

export async function fetchInventoryReport() {
  const { data } = await reportsClient.get('/reports/inventory');
  return data;
}

export default reportsClient;
