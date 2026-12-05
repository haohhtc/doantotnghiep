// Noi luu "cong ty (tenant) dang chon" dung chung giua CompanyContext (React) va axiosClient (khong
// phai React, khong doc duoc context/hook) - axiosClient can doc dong bo luc build request, truoc
// khi component nao kip render, nen khong the dung React Context thuan tuy cho gia tri nay.
const STORAGE_KEY = 'selectedTenantCode';

let currentTenantCode = localStorage.getItem(STORAGE_KEY) || null;

export function getTenantCode() {
  return currentTenantCode;
}

export function setTenantCode(code) {
  currentTenantCode = code || null;
  if (code) localStorage.setItem(STORAGE_KEY, code);
  else localStorage.removeItem(STORAGE_KEY);
}

// Gan header X-Tenant vao 1 axios instance rieng (AI service, Bao cao - khong di qua axiosClient)
// de cac service do doc dung Data Warehouse cua Cong ty dang dang nhap (DWH_<ma>).
export function attachTenantHeader(instance) {
  instance.interceptors.request.use((config) => {
    if (currentTenantCode) config.headers['X-Tenant'] = currentTenantCode;
    return config;
  });
  return instance;
}
