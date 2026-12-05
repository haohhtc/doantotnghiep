// Tien ich doc thong tin dang nhap tu localStorage (xem pages/Login - luu { username, fullName, role }
// sau khi goi /api/auth/login). Dung chung cho AppLayout (an menu) va cac trang danh muc (an nut).
export function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}

export function getCurrentRole() {
  return getCurrentUser()?.role || null;
}

export function hasAnyRole(...roles) {
  const role = getCurrentRole();
  return role != null && roles.includes(role);
}

// Quyen chi tiet (trang x hanh dong, vd "sales_order:confirm") - xem PermissionCatalog.java
// (Backend) + modal "Phan quyen" o Users/index.jsx. Chi dung de an/hien nut cho dung UX (lop
// bao ve THAT nam o Backend/SecurityConfig.java, khong phai o day) - ADMIN da duoc Backend tra
// ve san toan bo ma quyen trong permissions luc dang nhap nen khong can xu ly rieng o day.
export function hasPermission(code) {
  const permissions = getCurrentUser()?.permissions;
  return Array.isArray(permissions) && permissions.includes(code);
}

// Cap HO (adminHO / ADMIN): xem moi chi nhanh + AI/Bao cao toan Cong ty. false = chi du lieu cac
// chi nhanh duoc gan (adminNPP_xx, Thu kho...) - Backend chan that qua BranchAccessFilter.
export function isHeadOffice() {
  const user = getCurrentUser();
  return !!user && (user.headOffice === true || user.role === 'ADMIN');
}

// Chi nhanh (NPP) nguoi dung dang thuoc ve - null neu ADMIN (Admin HO, khong gioi han chi
// nhanh) hoac tai khoan chua duoc gan chi nhanh. Dung de gui kem len AI Chatbot, chan khong cho
// hoi du lieu chi nhanh/NPP khac - xem components/AiChatWidget.jsx + ai-services/chatbot/main.py.
export function getCurrentBranchCode() {
  return getCurrentUser()?.branchCode || null;
}

// Toan bo chi nhanh tai khoan nay duoc gan quan ly (mang [{id,code,name}], rong neu ADMIN hoac
// chua gan) - dung de gioi han dropdown "Chi nhanh" o Header (BranchContext.jsx): ADMIN luon xem
// het, nguoi khac chi duoc xem/chon trong dung danh sach nay (khong duoc tu chuyen sang chi
// nhanh khac ngoai pham vi duoc gan).
export function getCurrentUserBranches() {
  return getCurrentUser()?.branches || [];
}

// Decode phan payload cua JWT (khong xac thuc chu ky - chi doc claim "exp" de tu kiem tra
// het han o Frontend, xac thuc that van do Backend lam qua JwtUtil.isValid). JWT dung base64url
// (khac base64 thuong o cho "-"/"_" thay vi "+"/"/" va khong co padding "=").
function decodeJwtPayload(token) {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join('')
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// True neu token khong doc duoc hoac claim "exp" (giay, chuan JWT) da qua thoi diem hien tai.
export function isTokenExpired(token) {
  const payload = decodeJwtPayload(token);
  if (!payload?.exp) return true;
  return Date.now() >= payload.exp * 1000;
}
