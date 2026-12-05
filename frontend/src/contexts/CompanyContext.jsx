import { createContext, useContext, useEffect, useState } from 'react';
import axiosClient from '../api/axiosClient';
import { getTenantCode, setTenantCode } from '../state/tenantStore';

const CompanyContext = createContext(null);

function tenantFromToken() {
  try {
    const token = localStorage.getItem('token');
    if (!token) return null;
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.tenant || null;
  } catch {
    return null;
  }
}

// Danh sach Cong ty (tenant) co the chon - moi Cong ty la 1 database vat ly rieng (WEB_ORN/
// WEB_ACE/WEB_BEL - xem TenantController o Backend). Khac voi BranchContext: gia tri "dang chon"
// o day khong chi la 1 bo loc UI, ma quyet dinh TOAN BO cac request sau do noi vao database nao
// (qua header X-Tenant - xem api/axiosClient.js + state/tenantStore.js), nen phai duoc chon
// TRUOC khi dang nhap (xem pages/Login) - trang nay chi dung de HIEN THI ten Cong ty dang chon +
// cho phep "Doi cong ty" (dang xuat, quay lai man chon Cong ty - khong "hot-swap" giua chung vi
// tai khoan dang nhap chi ton tai trong DUNG 1 database cua 1 Cong ty).
export function CompanyProvider({ children }) {
  const [tenants, setTenants] = useState([]);
  const [selectedTenantCode, setSelectedTenantCodeState] = useState(() => getTenantCode());
  const [loading, setLoading] = useState(true);

  function loadTenants() {
    setLoading(true);
    axiosClient
      .get('/tenants', { skipCache: true })
      .then(({ data }) => {
        const list = data.data || [];
        setTenants(list);
        // Phien cu (dang nhap truoc khi co tinh nang Cong ty) chua luu ma tenant: lay tu claim
        // "tenant" trong JWT, khong co thi Backend dang dung tenant mac dinh (phan tu dau).
        const current = getTenantCode();
        if (!current || !list.some((t) => t.code === current)) {
          const fromToken = tenantFromToken();
          const code = list.some((t) => t.code === fromToken) ? fromToken : list[0]?.code;
          if (code) {
            setTenantCode(code);
            setSelectedTenantCodeState(code);
          }
        }
      })
      .catch(() => setTenants([]))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadTenants();
  }, []);

  function setSelectedTenantCode(code) {
    setTenantCode(code);
    setSelectedTenantCodeState(code);
  }

  const selectedTenant = tenants.find((t) => t.code === selectedTenantCode) || null;

  return (
    <CompanyContext.Provider
      value={{ tenants, selectedTenant, selectedTenantCode, setSelectedTenantCode, loading, reloadTenants: loadTenants }}
    >
      {children}
    </CompanyContext.Provider>
  );
}

export function useCompany() {
  const ctx = useContext(CompanyContext);
  if (!ctx) throw new Error('useCompany phai duoc dung ben trong CompanyProvider');
  return ctx;
}
