import { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Client } from '@stomp/stompjs';
import { useSession } from './SessionContext';
import { getBaseUrl } from '../api/client';

// Tinh luc ket noi (khong phai luc nap module) - APK lay link backend tu Vercel sau khi mo app.
const wsUrl = () => getBaseUrl().replace(/^http/, 'ws') + '/ws-native';
const NOTIF_MAX = 30;

// Bao cho App khi phieu Ung hang / Tra hang / Don Pre-order CUA DUNG NVBH nay vua duoc Xac nhan/Tu
// choi tren Web (eventType=ADVANCE_CONFIRMED/ADVANCE_REJECTED/RETURN_CONFIRMED/RETURN_REJECTED/
// ORDER_CONFIRMED, kem employeeId - xem InventoryEventPublisher/VanSaleAdvanceService/
// VanSaleReturnService/SalesOrderService o backend).
// Noi qua /ws-native (native WebSocket, KHONG qua SockJS vi sockjs-client phu thuoc
// API trinh duyet, khong chay duoc trong React Native) - cung 1 broker "/topic/inventory" voi Web.
// Hien thong bao he thong kieu Android (local notification qua expo-notifications - chay duoc
// trong Expo Go, khong can dev build) + luu 1 danh sach xem lai trong Header "Tổng quan".
// CHI luu trong bo nho (khong AsyncStorage) - mat khi tat han app: doi lai de KHONG phai them thu
// vien native nao khac, van test duoc qua Expo Go (quyet dinh cua nguoi dung, xem dalam.md).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const NotificationContext = createContext(null);

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications phai dung trong NotificationProvider');
  return ctx;
}

export function NotificationProvider({ children }) {
  const { session } = useSession();
  const employeeId = session?.employee?.id;
  const tenant = session?.tenant;
  const [notifications, setNotifications] = useState([]);
  const unreadCount = notifications.filter((n) => !n.read).length;
  // Phat lai cho cac man hinh khac (vd advance-return/index.js, [id].js) biet "co 1 phieu Ung/Tra
  // hang cua CHINH minh vua doi trang thai" de tu goi lai API tai du lieu - thong bao he thong
  // (Notifications.scheduleNotificationAsync) chi la banner, KHONG tu lam man hinh dang mo cap
  // nhat lai trang thai hien thi, phai dua vao gia tri nay (doi moi lan event hop le toi).
  const [lastInventoryEvent, setLastInventoryEvent] = useState(null);

  // Xin quyen + tao Android notification channel 1 lan khi co nhan vien dang nhap.
  useEffect(() => {
    if (!employeeId || Platform.OS === 'web') return;
    (async () => {
      if (Platform.OS === 'android') {
        try {
          // Bug co that cua Expo Go SDK 58 (expo/expo#53907, chua duoc Expo fix): goi ham nay
          // trong Expo Go nem NullPointerException ("Expo") - bat loi, de thu vien tu dung
          // channel du phong "Miscellaneous" khi gui thong bao (van hien duoc, chi khong tuy
          // chinh duoc ten/do uu tien channel trong Expo Go). Dev build thi goi nay se chay dung.
          await Notifications.setNotificationChannelAsync('default', {
            name: 'Thông báo',
            importance: Notifications.AndroidImportance.MAX,
          });
        } catch {
          // bo qua - xem comment tren
        }
      }
      try {
        const { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') {
          await Notifications.requestPermissionsAsync();
        }
      } catch {
        // bo qua - khong chan luong neu API quyen cung gap su co tren thiet bi/moi truong nao do
      }
    })();
  }, [employeeId]);

  useEffect(() => {
    if (!employeeId || Platform.OS === 'web') return undefined;

    const client = new Client({
      brokerURL: wsUrl(),
      reconnectDelay: 5000,
      onConnect: () => {
        const ADVANCE_EVENTS = ['ADVANCE_CONFIRMED', 'ADVANCE_REJECTED'];
        const RETURN_EVENTS = ['RETURN_CONFIRMED', 'RETURN_REJECTED'];
        const ORDER_EVENTS = ['ORDER_CONFIRMED'];
        client.subscribe('/topic/inventory', (msg) => {
          const { eventType, employeeId: targetEmployeeId, docNumber, tenant: eventTenant } = JSON.parse(msg.body);
          // employeeId trung nhau giua cac Cong ty (moi Cong ty 1 database) - bo qua su kien Cong ty khac.
          if (tenant && eventTenant && eventTenant !== tenant) return;
          if (![...ADVANCE_EVENTS, ...RETURN_EVENTS, ...ORDER_EVENTS].includes(eventType)) return;
          if (Number(targetEmployeeId) !== Number(employeeId)) return;

          const isReturn = RETURN_EVENTS.includes(eventType);
          const isOrder = ORDER_EVENTS.includes(eventType);
          const isRejected = eventType.endsWith('_REJECTED');
          const label = isOrder ? 'Đơn hàng' : isReturn ? 'Trả hàng' : 'Ứng hàng';
          const title = isRejected ? `${label} đã bị từ chối` : `${label} đã được xác nhận`;
          const body = isRejected
            ? (docNumber ? `Phiếu ${docNumber} đã bị kho từ chối.` : `Phiếu ${label.toLowerCase()} của bạn đã bị kho từ chối.`)
            : isOrder
              ? (docNumber ? `Đơn ${docNumber} đã được xác nhận.` : `Đơn hàng của bạn đã được xác nhận.`)
              : (docNumber
                  ? `Phiếu ${docNumber} đã được kho xác nhận - tồn kho đã cập nhật.`
                  : `Phiếu ${label.toLowerCase()} của bạn đã được kho xác nhận.`);

          Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {});
          setLastInventoryEvent({ eventType, docNumber, at: Date.now() });

          setNotifications((prev) =>
            [
              {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                title,
                body,
                createdAt: Date.now(),
                read: false,
              },
              ...prev,
            ].slice(0, NOTIF_MAX)
          );
        });
      },
    });
    client.activate();
    return () => client.deactivate();
  }, [employeeId, tenant]);

  function markAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, markAllRead, lastInventoryEvent }}>
      {children}
    </NotificationContext.Provider>
  );
}
