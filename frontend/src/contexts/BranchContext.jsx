import { createContext, useContext, useEffect, useState } from 'react';
import axiosClient from '../api/axiosClient';
import { getCurrentUserBranches, isHeadOffice } from '../utils/auth';

const BranchContext = createContext(null);

const STORAGE_KEY = 'selectedBranchId';

// Chi nhanh dang chon toan cuc - lam nen cho loc Kho/Ton kho (Nhom 2) va validate Sales Order
// (Nhom 6). Luu vao localStorage de giu lua chon qua cac lan reload, nhung luon doi chieu lai
// voi danh sach chi nhanh that tu API (tranh giu 1 id da bi xoa).
//
// Gioi han truy cap: ADMIN luon xem/chon duoc TAT CA chi nhanh (khong doi, nhu truoc gio). Nguoi
// khac CHI duoc xem/chon trong dung tap chi nhanh tai khoan minh duoc gan (User.branches, xem
// Users/index.jsx) - khong con tu do chuyen sang chi nhanh bat ky nhu truoc nua (truoc day day la
// 1 bo loc UI thuan tuy, khong gan voi quyen han cua tai khoan dang nhap).
//
// HO (Tru so chinh, Branch.isHo - moi Cong ty dung 1): chi de HIEN THI va la lua chon MAC DINH
// khi vao he thong (Login xoa lua chon cu). HO KHONG co kho rieng va KHONG gop du lieu toan Cong ty
// - muon xem chi nhanh/NPP nao thi chon dung chi nhanh do o BranchSelector. Phan quyen: ADMIN va
// tai khoan duoc gan vao HO chon duoc MOI chi nhanh; tai khoan khac chi chon trong tap duoc gan.
export function BranchProvider({ children }) {
  const [branches, setBranches] = useState([]);
  const [activeBranchId, setActiveBranchIdState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? Number(saved) : null;
  });
  const [loading, setLoading] = useState(true);

  function loadBranches() {
    setLoading(true);
    axiosClient
      .get('/branches', { skipCache: true })
      .then(({ data }) => {
        const all = data.data || [];
        const assignedIds = getCurrentUserBranches().map((b) => b.id);
        // Cap HO (ADMIN / duoc gan HO) -> xem/chon duoc moi chi nhanh.
        const assignedToHO = all.some((b) => b.isHo && assignedIds.includes(b.id));
        const list = isHeadOffice() || assignedToHO ? all : all.filter((b) => assignedIds.includes(b.id));
        // HO len dau danh sach
        list.sort((a, b) => Number(!!b.isHo) - Number(!!a.isHo));
        setBranches(list);
        setActiveBranchIdState((prev) => {
          if (prev && list.some((b) => b.id === prev)) return prev;
          const fallback = list.find((b) => b.isHo) || list.find((b) => b.active) || list[0];
          if (fallback) localStorage.setItem(STORAGE_KEY, String(fallback.id));
          return fallback ? fallback.id : null;
        });
      })
      .catch(() => setBranches([]))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadBranches();
  }, []);

  function setSelectedBranchId(id) {
    setActiveBranchIdState(id);
    if (id) localStorage.setItem(STORAGE_KEY, String(id));
    else localStorage.removeItem(STORAGE_KEY);
  }

  const activeBranch = branches.find((b) => b.id === activeBranchId) || null;
  const isHO = !!activeBranch?.isHo;

  return (
    <BranchContext.Provider
      value={{
        branches,
        activeBranch,
        activeBranchId,
        isHO,
        selectedBranch: activeBranch,
        selectedBranchId: activeBranchId,
        setSelectedBranchId,
        loading,
        reloadBranches: loadBranches,
      }}
    >
      {children}
    </BranchContext.Provider>
  );
}

export function useBranch() {
  const ctx = useContext(BranchContext);
  if (!ctx) throw new Error('useBranch phai duoc dung ben trong BranchProvider');
  return ctx;
}
