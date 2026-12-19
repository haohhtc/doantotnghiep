import axiosClient from '../api/axiosClient';
import { getTenantCode } from '../state/tenantStore';

// Cache danh sach quy doi theo nhom - truoc day KHONG het han (chi goi API 1 lan/tab, giu mai
// mai), neu Admin sua lai nhom quy doi cua san pham (vd bo bot 1 DVT) thi tab dang mo van tiep tuc
// hien DVT cu da bi go, nguoi dung chon trung phai roi moi bi Backend bao loi luc Luu (phat hien
// qua truong hop CT002 - xem dalam.md). Them TTL 2 phut (giong axiosClient.js) de tu lam moi,
// khong can nguoi dung tu F5 lai trang.
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 phut
const groupCache = new Map(); // tenant + groupId -> { options, expiry }

// Tra ve [{ value: uomId, label: ten DVT, factor }] cac DVT co the chon cho 1 san pham (theo nhom quy
// doi cua san pham). San pham chua co nhom quy doi -> [] (dong khong co DVT, he so 1).
export async function fetchUomOptions(product) {
  const groupId = product?.uomGroup?.id;
  if (!groupId) return [];
  const key = JSON.stringify([getTenantCode(), groupId]);
  const cached = groupCache.get(key);
  if (cached && cached.expiry > Date.now()) return cached.options;

  const { data } = await axiosClient.get(`/uom-groups/${groupId}/conversions`);
  const options = data.data.map((c) => ({ value: c.uom.id, label: c.uom.name, factor: Number(c.factor) }));
  groupCache.set(key, { options, expiry: Date.now() + CACHE_TTL_MS });
  return options;
}

export function defaultUomId(product, options) {
  const preferred = product?.saleUom?.id;
  if (preferred && options.some((o) => o.value === preferred)) return preferred;
  return options[0]?.value;
}
