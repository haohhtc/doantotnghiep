// Thong bao "1 lan" truyen tu man nay sang man ke tiep (vd tao phieu xong -> quay ve danh sach thi
// danh sach hien banner thanh cong). Doc xong la xoa, khong hien lai lan sau.
let pending = null;

export function setFlash(value) {
  pending = value;
}

export function takeFlash() {
  const value = pending;
  pending = null;
  return value;
}
