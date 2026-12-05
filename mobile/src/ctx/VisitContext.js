import { createContext, useContext, useState } from 'react';

// 1 NVBH CHI duoc "ghe tham" 1 Khach hang tai 1 thoi diem - phai bam "Ket thuc ghe tham" (xem
// customers/visit.js) cho khach dang ghe truoc thi moi bam "Ghe tham" duoc khach khac (xem
// customers/index.js) - theo yeu cau nguoi dung. CHI luu trong bo nho (khong AsyncStorage, giong
// quyet dinh da chot cho NotificationContext) - mat khi tat han app: neu bi "ket lai" do app tat
// giua chung 1 luot ghe tham, mo lai app se tu do, khong bi khoa mai.
const VisitContext = createContext(null);

export function VisitProvider({ children }) {
  const [activeVisit, setActiveVisit] = useState(null); // { customerId, customerName } | null

  function startVisit(customerId, customerName) {
    setActiveVisit({ customerId: Number(customerId), customerName });
  }

  function endVisit() {
    setActiveVisit(null);
  }

  return (
    <VisitContext.Provider value={{ activeVisit, startVisit, endVisit }}>
      {children}
    </VisitContext.Provider>
  );
}

export function useVisit() {
  const ctx = useContext(VisitContext);
  if (!ctx) throw new Error('useVisit phai dung trong VisitProvider');
  return ctx;
}
