import { useEffect, useState } from 'react';
import { Layout, Menu, Space, Button, Breadcrumb, Avatar, Badge, Popover, List, Typography, Empty, Alert } from 'antd';
import {
  HomeOutlined, AppstoreOutlined, ShoppingCartOutlined,
  DatabaseOutlined, SafetyOutlined, LogoutOutlined, MenuFoldOutlined,
  MenuUnfoldOutlined, UserOutlined, EnvironmentOutlined, GlobalOutlined, BankOutlined,
  ContainerOutlined, ClusterOutlined, CompassOutlined, TagOutlined, IdcardOutlined, BarChartOutlined,
  ShoppingOutlined, AlertOutlined, WarningOutlined, RobotOutlined, BellOutlined,
} from '@ant-design/icons';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { getCurrentUser, hasPermission } from '../utils/auth';
import { BranchProvider, useBranch } from '../contexts/BranchContext';
import BranchSelector from './BranchSelector';
import { CompanyProvider } from '../contexts/CompanyContext';
import { getTenantCode } from '../state/tenantStore';

const { Text } = Typography;

// Chuong thong bao tren Header (yeu cau nguoi dung - truoc day thong bao Realtime chi hien
// notification.open() roi mat, khong xem lai duoc) - nghe CUNG topic WebSocket
// /topic/inventory nhu Inventories/index.jsx (xem comment o do) nhung GAN O HEADER (luon mount
// moi trang, khong chi rieng trang Ton kho) va LUU LAI danh sach vao localStorage de xem lai duoc
// + song sot qua lan F5. Khong goi loadData() gi ca o day - chi la noi "xem lai", viec tu goi lai
// du lieu van do tung trang (vd Inventories) tu lam rieng qua ket noi WebSocket cua no.
const NOTIF_STORAGE_KEY = 'erp_notifications';
const NOTIF_MAX = 30;
const NOTIF_EVENT_LABEL = {
  VAN_SALE: 'vừa tạo đơn Van Sale',
  ADVANCE: 'vừa tạo phiếu Ứng hàng',
  RETURN: 'vừa tạo phiếu Trả hàng',
  ORDER_CREATED: 'vừa tạo đơn hàng',
};
// Tin chi de cac trang tu tai lai du lieu (ton kho doi, don duoc sua/duyet/huy) - khong dua vao chuong.
const NOTIF_SILENT_EVENTS = ['STOCK_CHANGED', 'ORDER_UPDATED', 'ORDER_CONFIRMED', 'ORDER_CANCELLED', 'ORDER_DELETED'];
const NOTIF_WS_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api').replace(/\/api\/?$/, '') + '/ws';

function loadStoredNotifications() {
  try {
    return JSON.parse(localStorage.getItem(NOTIF_STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

// Cac trang chung tu/du lieu theo chi nhanh - HO (Tru so chinh) khong co kho/khach hang nen dung o
// HO thi danh sach trong va KHONG tao duoc chung tu (vd dat don khong co KH/kho de chon).
const BRANCH_DATA_PREFIXES = ['/sales', '/sales-orders', '/inventory', '/goods-receipts', '/purchase', '/customers', '/route-masters'];

// Nhac ro khi dang dung o HO tren trang du lieu chi nhanh (truoc day chi thay bang trong / form dat
// don khong co gi de chon, trong nhu bi loi) + nut chon nhanh 1 NPP.
function HoNotice() {
  const { isHO, branches, setSelectedBranchId } = useBranch();
  const { pathname } = useLocation();
  if (!isHO || !BRANCH_DATA_PREFIXES.some((p) => pathname.startsWith(p))) return null;
  const npps = branches.filter((b) => !b.isHo && b.active !== false);
  return (
    <Alert
      type="info"
      showIcon
      style={{ marginBottom: 16 }}
      message="Bạn đang ở HO - Trụ sở chính (chỉ hiển thị, không có kho/khách hàng)"
      description={
        <Space wrap>
          <span>Chọn NPP để xem dữ liệu và tạo chứng từ (đặt đơn, nhập/xuất kho...):</span>
          {npps.map((b) => (
            <Button key={b.id} size="small" type="primary" ghost onClick={() => setSelectedBranchId(b.id)}>
              {b.code} - {b.name}
            </Button>
          ))}
        </Space>
      }
    />
  );
}

// Tach rieng component nay (thay vi de thang trong AppLayout) de goi duoc useBranch() - AppLayout
// la noi DUNG <BranchProvider> bao quanh toan bo Layout nen ban than AppLayout khong the doc
// duoc Context do minh vua tao ra, phai la 1 component con nam BEN TRONG Provider do.
// Loc theo branchId (chi nhanh NVBH dang phu trach, backend dinh kem trong moi tin hieu - xem
// InventoryEventPublisher) - KHONG hien/dem thong bao cua chi nhanh khac voi chi nhanh dang chon
// o Header (yeu cau nguoi dung). Van LUU het moi tin hieu (kem branchId) vao localStorage de khi
// doi sang chi nhanh khac van thay dung lich su cua chi nhanh do, khong mat du lieu.
function HeaderNotifications() {
  const { selectedBranchId } = useBranch();
  const [notifications, setNotifications] = useState(loadStoredNotifications);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNotifications = notifications.filter(
    (n) => !selectedBranchId || n.branchId == null || n.branchId === selectedBranchId
  );
  const unreadCount = visibleNotifications.filter((n) => !n.read).length;

  useEffect(() => {
    const client = new Client({
      webSocketFactory: () => new SockJS(NOTIF_WS_URL),
      reconnectDelay: 5000,
      onConnect: () => {
        client.subscribe('/topic/inventory', (msg) => {
          const { eventType, employeeName, branchId, tenant } = JSON.parse(msg.body);
          if (tenant && tenant !== getTenantCode()) return;
          if (NOTIF_SILENT_EVENTS.includes(eventType)) return;
          setNotifications((prev) => {
            const next = [
              {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                description: `${employeeName || 'NVBH'} ${NOTIF_EVENT_LABEL[eventType] || 'vừa tạo giao dịch mới'}`,
                createdAt: Date.now(),
                read: false,
                branchId: branchId == null ? null : Number(branchId),
              },
              ...prev,
            ].slice(0, NOTIF_MAX);
            localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
            return next;
          });
        });
      },
    });
    client.activate();
    return () => client.deactivate();
  }, []);

  function handleNotifOpenChange(open) {
    setNotifOpen(open);
    if (open) {
      setNotifications((prev) => {
        const next = prev.map((n) =>
          !selectedBranchId || n.branchId == null || n.branchId === selectedBranchId ? { ...n, read: true } : n
        );
        localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    }
  }

  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      open={notifOpen}
      onOpenChange={handleNotifOpenChange}
      title="Thông báo"
      content={
        <div style={{ width: 320, maxHeight: 360, overflowY: 'auto' }}>
          {visibleNotifications.length === 0 ? (
            <Empty description="Chưa có thông báo" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <List
              size="small"
              dataSource={visibleNotifications}
              renderItem={(n) => (
                <List.Item>
                  <div>
                    <div>{n.description}</div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {new Date(n.createdAt).toLocaleString('vi-VN')}
                    </Text>
                  </div>
                </List.Item>
              )}
            />
          )}
        </div>
      }
    >
      <Badge count={unreadCount} size="small">
        <BellOutlined style={{ fontSize: 18, cursor: 'pointer' }} />
      </Badge>
    </Popover>
  );
}

const { Sider, Header, Content } = Layout;

// Menu bam sat cau truc module da dung trong backend/ (category, inbound, sales, inventory, user/role)
// Nhom "he-thong" (Nguoi dung/Phan quyen) chi ADMIN duoc thay - build dong theo role dang nhap,
// khop voi ProtectedRoute allowedRoles=['ADMIN'] o AppRoutes.jsx (tranh hien menu roi bi chan 403).
// Anh xa tung route sang (cac) ma quyen ":view" tuong ung trong he thong Phan quyen moi
// (PermissionCatalog o backend) - dung de AN HAN muc menu khi user khong co quyen view trang do,
// thay vi de muc van hien roi bam vao moi bao loi "Ban khong co quyen..." (nguoi dung bao loi nay
// khi tat quyen "Tra hang NCC" cho 1 user nhung menu van hien nhu cu). Route KHONG co trong map
// nay = chua nam trong he thong Phan quyen moi (van dung Role nhu cu) - luon hien binh thuong. 1
// route co the anh xa toi NHIEU ma quyen (vd "/units" gom 2 tab Don vi tinh + Nhom quy doi, "/inventory/transfer-confirmation"
// gom ca Dieu chuyen kho lan Ung hang) - chi can co 1 trong so do la du de hien muc menu.
const ROUTE_PERMISSION_MAP = {
  // Bao cao: hien menu neu co it nhat 1 the bao cao duoc phan quyen (xem PermissionCatalog nhom REPORT).
  '/reports/sales': ['dashboard', 'dashboard_npp', 'dashboard_giam_sat', 'chi_tiet_bh', 'ds_theo_kh', 'chi_tiet_don',
    'theo_doi_sl', 'sl_theo_npp', 'sl_theo_nv', 'sl_theo_kh'].map((a) => `report_sales:${a}`),
  '/reports/inventory': ['dashboard_tonkho', 'ton_kho_hien_tai', 'bien_dong_kho', 'nhap_kho'].map((a) => `report_kho:${a}`),
  '/products': ['product:view'],
  '/product-categories': ['product_category:view'],
  '/product-groups': ['product_group:view'],
  '/customers': ['customer:view'],
  '/customer-groups': ['customer_group:view'],
  '/customer-channels': ['customer_channel:view'],
  '/vendors': ['supplier:view'],
  '/mdm-import': ['branch:create', 'customer:create', 'customer_channel:create', 'customer_group:create', 'district:create', 'employee:create', 'employee_position:create', 'price_list:create', 'product:create', 'product_category:create', 'product_group:create', 'province:create', 'region:create', 'route_master:create', 'salesman_type:create', 'selling_zone:create', 'supplier:create', 'tax_group:create', 'uom:create', 'uom_group:create', 'ward:create', 'warehouse:create'],
  '/warehouses': ['warehouse:view'],
  '/branches': ['branch:view'],
  '/selling-zones': ['selling_zone:view'],
  '/route-masters': ['route_master:view'],
  '/regions': ['region:view'],
  '/provinces': ['province:view'],
  '/districts': ['district:view'],
  '/wards': ['ward:view'],
  '/units': ['uom:view', 'uom_group:view'],
  '/tax-groups': ['tax_group:view'],
  '/price-lists': ['price_list:view'],
  '/employees': ['employee:view'],
  '/employee-positions': ['employee_position:view'],
  '/salesman-types': ['salesman_type:view'],
  '/company': ['company:view'],

  '/sales/sales-request': ['sales_request:view'],
  '/sales-orders': ['sales_order:view'],
  '/sales/delivery-orders': ['delivery_order:view'],
  '/sales/invoices': ['invoice:view'],
  '/sales/returns': ['sales_return:view'],

  '/inventory/inventories': ['stock:view'],
  '/goods-receipts': ['goods_receipt:view'],
  '/inventory/goods-issue': ['goods_issue:view'],
  '/inventory/transfer': ['inventory_transfer:view'],
  '/inventory/transfer-confirmation': ['inventory_transfer:view', 'van_sale_advance:view', 'van_sale_return:view'],
  '/inventory/stock-counting': ['stock_take:view'],

  '/purchase/purchase-request': ['purchase_request:view'],
  '/purchase/goods-return': ['purchase_return:view'],

  '/users': ['system_user:view'],
  '/roles': ['system_role:view'],
  '/system/login-logs': ['system_login_log:view'],
  '/system/numbering-configs': ['system_numbering_config:view'],
  '/system/login-devices': ['system_active_session:view'],
};

function isRouteVisible(key) {
  const required = ROUTE_PERMISSION_MAP[key];
  if (!required) return true;
  return required.some((code) => hasPermission(code));
}

// Loc de quy: bo cac muc la (key la duong dan route) khong du quyen view, roi bo luon nhom cha
// neu loc xong rong het (vd ca nhom "Mua hàng" se tu an neu khong con trang con nao duoc xem).
function filterMenuByPermission(items) {
  return items
    .map((item) => {
      if (item.children) {
        const children = filterMenuByPermission(item.children);
        if (children.length === 0) return null;
        return { ...item, children };
      }
      if (item.key === '/' || isRouteVisible(item.key)) return item;
      return null;
    })
    .filter(Boolean);
}

function buildMenuItems(role) {
  const items = [
    { key: '/', icon: <HomeOutlined />, label: <Link to="/">Trang chủ</Link> },
    {
      key: 'danh-muc', icon: <AppstoreOutlined />, label: 'Danh mục',
      children: [
        {
          key: 'vung-dia-ly', icon: <GlobalOutlined />, label: 'Vùng địa lý',
          children: [
            { key: '/regions', label: <Link to="/regions">Vùng</Link> },
            { key: '/provinces', label: <Link to="/provinces">Tỉnh/Thành phố</Link> },
            { key: '/districts', label: <Link to="/districts">Quận/Huyện</Link> },
            { key: '/wards', label: <Link to="/wards">Phường/Xã</Link> },
          ],
        },
        {
          key: 'sales-organization', icon: <ClusterOutlined />, label: 'Sales Organization',
          children: [
            { key: '/selling-zones', label: <Link to="/selling-zones">Vùng bán hàng</Link> },
          ],
        },
        {
          key: 'company-setup', icon: <BankOutlined />, label: 'Company Setup',
          children: [
            { key: '/company', label: <Link to="/company">Công ty</Link> },
            { key: '/vendors', label: <Link to="/vendors">Nhà cung cấp</Link> },
            { key: '/branches', label: <Link to="/branches">Chi nhánh</Link> },
            { key: '/warehouses', label: <Link to="/warehouses">Kho</Link> },
            { key: '/mdm-import', label: <Link to="/mdm-import">Nhập dữ liệu Excel</Link> },
          ],
        },
        {
          key: 'san-pham', icon: <ContainerOutlined />, label: 'Sản phẩm',
          children: [
            { key: '/products', label: <Link to="/products">Sản phẩm</Link> },
            { key: '/product-categories', label: <Link to="/product-categories">Thuộc tính</Link> },
            { key: '/product-groups', label: <Link to="/product-groups">Nhóm sản phẩm</Link> },
            { key: '/units', label: <Link to="/units">Đơn vị tính</Link> },
            { key: '/tax-groups', label: <Link to="/tax-groups">Nhóm thuế</Link> },
          ],
        },
        {
          key: 'bang-gia', icon: <TagOutlined />, label: 'Bảng giá',
          children: [
            { key: '/price-lists', label: <Link to="/price-lists">Bảng giá</Link> },
          ],
        },
        {
          key: 'khach-hang', icon: <IdcardOutlined />, label: 'Khách hàng',
          children: [
            { key: '/customers', label: <Link to="/customers">Khách hàng</Link> },
            { key: '/customer-groups', label: <Link to="/customer-groups">Nhóm khách hàng</Link> },
            { key: '/customer-channels', label: <Link to="/customer-channels">Kênh bán hàng</Link> },
          ],
        },
        {
          key: 'nhan-vien', icon: <UserOutlined />, label: 'Nhân viên',
          children: [
            // Employee tach bang rieng khoi User (V21) - khong con tro ve /users nua, xem
            // backend/.../category/employee/. "Người dùng" (tai khoan dang nhap) van o nhom Hệ thống.
            { key: '/employees', label: <Link to="/employees">Nhân viên</Link> },
            { key: '/employee-positions', label: <Link to="/employee-positions">Chức vụ</Link> },
            { key: '/salesman-types', label: <Link to="/salesman-types">Loại nhân viên bán hàng</Link> },
          ],
        },
        {
          key: 'route-mcp', icon: <CompassOutlined />, label: 'Route & MCP',
          children: [
            { key: '/route-masters', label: <Link to="/route-masters">Khung tuyến</Link> },
          ],
        },
      ],
    },
    {
      key: 'sales-order', icon: <ShoppingCartOutlined />, label: 'Bán hàng (Sales Order)',
      children: [
        { key: '/sales-orders', label: <Link to="/sales-orders">Đơn hàng bán</Link> },
        { key: '/sales/delivery-orders', label: <Link to="/sales/delivery-orders">Đơn giao hàng</Link> },
        { key: '/sales/invoices', label: <Link to="/sales/invoices">Hóa đơn</Link> },
        { key: '/sales/returns', label: <Link to="/sales/returns">Trả hàng</Link> },
        { key: '/sales/printed-note', label: <Link to="/sales/printed-note">Phiếu in nhanh</Link> },
      ],
    },
    {
      key: 'ton-kho', icon: <DatabaseOutlined />, label: 'Tồn kho',
      children: [
        { key: '/inventory/inventories', label: <Link to="/inventory/inventories">Tồn kho</Link> },
        { key: '/goods-receipts', label: <Link to="/goods-receipts">Phiếu nhập kho</Link> },
        { key: '/inventory/goods-issue', label: <Link to="/inventory/goods-issue">Phiếu xuất kho</Link> },
        { key: '/inventory/transfer', label: <Link to="/inventory/transfer">Chuyển hàng tồn kho</Link> },
        { key: '/inventory/transfer-confirmation', label: <Link to="/inventory/transfer-confirmation">Xác nhận di chuyển hàng tồn kho</Link> },
        { key: '/inventory/stock-counting', label: <Link to="/inventory/stock-counting">Kiểm kê kho</Link> },
      ],
    },
    {
      key: 'purchase-order', icon: <ShoppingOutlined />, label: 'Mua hàng (Purchase Order)',
      children: [
        { key: '/purchase/purchase-request', label: <Link to="/purchase/purchase-request">Yêu cầu mua hàng</Link> },
        { key: '/purchase/goods-return', label: <Link to="/purchase/goods-return">Trả hàng NCC</Link> },
      ],
    },
  ];

  // AI cap cho ca adminHO va adminNPP - service AI tu loc theo JWT, adminNPP chi thay du lieu
  // NPP minh (xem ai-services/common/auth_scope.py).
  {
    items.push({
      key: 'ai-thong-minh', icon: <RobotOutlined />, label: 'AI thông minh',
      children: [
        { key: '/ai/stock-risk', icon: <WarningOutlined />, label: <Link to="/ai/stock-risk">Cảnh báo tồn kho</Link> },
        { key: '/ai/anomalies', icon: <AlertOutlined />, label: <Link to="/ai/anomalies">Phát hiện bất thường</Link> },
      ],
    });
  }

  // Bao cao: ai cung vao duoc trang, tung the an/hien theo quyen report_* va DU LIEU tu dong loc
  // theo chi nhanh duoc gan (service Bao cao doc JWT) - adminNPP_xx chi thay so lieu NPP minh.
  {
    items.push({
      key: 'bao-cao', icon: <BarChartOutlined />, label: 'Báo cáo',
      children: [
        { key: '/reports/sales', label: <Link to="/reports/sales">BC bán hàng</Link> },
        { key: '/reports/inventory', label: <Link to="/reports/inventory">BC kho</Link> },
      ],
    });
  }

  if (role === 'ADMIN') {
    items.push({
      key: 'he-thong', icon: <SafetyOutlined />, label: 'Hệ thống',
      children: [
        { key: '/users', label: <Link to="/users">Người dùng</Link> },
        { key: '/roles', label: <Link to="/roles">Vai trò (Role)</Link> },
        { key: '/system/login-logs', label: <Link to="/system/login-logs">Nhật ký đăng nhập</Link> },
        { key: '/system/numbering-configs', label: <Link to="/system/numbering-configs">Cấu hình đánh số chứng từ</Link> },
        { key: '/system/login-devices', label: <Link to="/system/login-devices">Quản lý thiết bị đăng nhập</Link> },
      ],
    });
  }

  // ADMIN luon co du PERM_xxx (xem AuthService.resolvePermissions o backend) nen loc nay khong
  // an mat gi voi ADMIN - chi thuc su loc voi user da bi han che quyen rieng tung trang.
  return filterMenuByPermission(items);
}

// Duong dan breadcrumb theo tung route - khop voi nhom module trong menuItems o tren.
const BREADCRUMB_MAP = {
  '/': ['Trang chủ'],
  '/products': ['Danh mục', 'Sản phẩm', 'Sản phẩm'],
  '/product-categories': ['Danh mục', 'Sản phẩm', 'Thuộc tính'],
  '/product-groups': ['Danh mục', 'Sản phẩm', 'Nhóm sản phẩm'],
  '/units': ['Danh mục', 'Sản phẩm', 'Đơn vị tính'],
  '/tax-groups': ['Danh mục', 'Sản phẩm', 'Nhóm thuế'],
  '/price-lists': ['Danh mục', 'Bảng giá', 'Bảng giá'],
  '/customers': ['Danh mục', 'Khách hàng', 'Khách hàng'],
  '/customer-groups': ['Danh mục', 'Khách hàng', 'Nhóm khách hàng'],
  '/customer-channels': ['Danh mục', 'Khách hàng', 'Kênh bán hàng'],
  '/company': ['Danh mục', 'Company Setup', 'Công ty'],
  '/vendors': ['Danh mục', 'Company Setup', 'Nhà cung cấp'],
  '/branches': ['Danh mục', 'Company Setup', 'Chi nhánh'],
  '/warehouses': ['Danh mục', 'Company Setup', 'Kho'],
  '/mdm-import': ['Danh mục', 'Company Setup', 'Nhập dữ liệu Excel'],
  '/selling-zones': ['Danh mục', 'Sales Organization', 'Vùng bán hàng'],
  '/route-masters': ['Danh mục', 'Route & MCP', 'Khung tuyến'],
  '/employees': ['Danh mục', 'Nhân viên', 'Nhân viên'],
  '/employee-positions': ['Danh mục', 'Nhân viên', 'Chức vụ'],
  '/salesman-types': ['Danh mục', 'Nhân viên', 'Loại nhân viên bán hàng'],
  '/regions': ['Danh mục', 'Vùng địa lý', 'Vùng'],
  '/provinces': ['Danh mục', 'Vùng địa lý', 'Tỉnh/Thành phố'],
  '/districts': ['Danh mục', 'Vùng địa lý', 'Quận/Huyện'],
  '/wards': ['Danh mục', 'Vùng địa lý', 'Phường/Xã'],
  '/sales/sales-request': ['Bán hàng', 'Yêu cầu bán hàng'],
  '/sales-orders': ['Bán hàng', 'Đơn hàng bán'],
  '/sales/delivery-orders': ['Bán hàng', 'Đơn giao hàng'],
  '/sales/invoices': ['Bán hàng', 'Hóa đơn'],
  '/sales/returns': ['Bán hàng', 'Trả hàng'],
  '/sales/printed-note': ['Bán hàng', 'Phiếu in nhanh'],
  '/purchase/purchase-request': ['Mua hàng', 'Yêu cầu mua hàng'],
  '/purchase/goods-return': ['Mua hàng', 'Trả hàng NCC'],
  '/inventory/inventories': ['Tồn kho', 'Tồn kho'],
  '/goods-receipts': ['Tồn kho', 'Phiếu nhập kho'],
  '/inventory/goods-issue': ['Tồn kho', 'Phiếu xuất kho'],
  '/inventory/transfer': ['Tồn kho', 'Chuyển hàng tồn kho'],
  '/inventory/transfer-confirmation': ['Tồn kho', 'Xác nhận di chuyển hàng tồn kho'],
  '/inventory/stock-counting': ['Tồn kho', 'Kiểm kê kho'],
  '/users': ['Hệ thống', 'Người dùng'],
  '/roles': ['Hệ thống', 'Vai trò (Role)'],
  '/system/login-logs': ['Hệ thống', 'Nhật ký đăng nhập'],
  '/system/numbering-configs': ['Hệ thống', 'Cấu hình đánh số chứng từ'],
  '/system/login-devices': ['Hệ thống', 'Quản lý thiết bị đăng nhập'],
  '/ai/stock-risk': ['AI thông minh', 'Cảnh báo tồn kho'],
  '/ai/anomalies': ['AI thông minh', 'Phát hiện bất thường'],
  '/reports/sales': ['Báo cáo', 'BC bán hàng'],
  '/reports/inventory': ['Báo cáo', 'BC kho'],
  '/reports/purchase': ['Báo cáo', 'BC mua hàng'],
  '/reports/catalog': ['Báo cáo', 'BC danh mục'],
};

// Danh sach key cua cac submenu cha (theo thu tu tu ngoai vao trong) ung voi tung route -
// dung de tu dong mo dung nhanh submenu chua route dang đứng, khong dua vao hanh vi mac dinh
// cua AntD (co the khac nhau giua cac phien ban) - xem ham computeOpenKeys ben duoi.
const MENU_ANCESTOR_KEYS = {
  '/products': ['danh-muc', 'san-pham'],
  '/product-categories': ['danh-muc', 'san-pham'],
  '/product-groups': ['danh-muc', 'san-pham'],
  '/units': ['danh-muc', 'san-pham'],
  '/tax-groups': ['danh-muc', 'san-pham'],
  '/price-lists': ['danh-muc', 'bang-gia'],
  '/customers': ['danh-muc', 'khach-hang'],
  '/customer-groups': ['danh-muc', 'khach-hang'],
  '/customer-channels': ['danh-muc', 'khach-hang'],
  '/company': ['danh-muc', 'company-setup'],
  '/vendors': ['danh-muc', 'company-setup'],
  '/branches': ['danh-muc', 'company-setup'],
  '/warehouses': ['danh-muc', 'company-setup'],
  '/mdm-import': ['danh-muc', 'company-setup'],
  '/selling-zones': ['danh-muc', 'sales-organization'],
  '/route-masters': ['danh-muc', 'route-mcp'],
  '/employees': ['danh-muc', 'nhan-vien'],
  '/employee-positions': ['danh-muc', 'nhan-vien'],
  '/salesman-types': ['danh-muc', 'nhan-vien'],
  '/regions': ['danh-muc', 'vung-dia-ly'],
  '/provinces': ['danh-muc', 'vung-dia-ly'],
  '/districts': ['danh-muc', 'vung-dia-ly'],
  '/wards': ['danh-muc', 'vung-dia-ly'],
  '/sales/sales-request': ['sales-order'],
  '/sales-orders': ['sales-order'],
  '/sales/delivery-orders': ['sales-order'],
  '/sales/invoices': ['sales-order'],
  '/sales/returns': ['sales-order'],
  '/sales/printed-note': ['sales-order'],
  '/purchase/purchase-request': ['purchase-order'],
  '/purchase/goods-return': ['purchase-order'],
  '/inventory/inventories': ['ton-kho'],
  '/goods-receipts': ['ton-kho'],
  '/inventory/goods-issue': ['ton-kho'],
  '/inventory/transfer': ['ton-kho'],
  '/inventory/transfer-confirmation': ['ton-kho'],
  '/inventory/stock-counting': ['ton-kho'],
  '/users': ['he-thong'],
  '/roles': ['he-thong'],
  '/system/login-logs': ['he-thong'],
  '/system/numbering-configs': ['he-thong'],
  '/system/login-devices': ['he-thong'],
  '/ai/stock-risk': ['ai-thong-minh'],
  '/ai/anomalies': ['ai-thong-minh'],
  '/reports/sales': ['bao-cao'],
  '/reports/inventory': ['bao-cao'],
  '/reports/purchase': ['bao-cao'],
  '/reports/catalog': ['bao-cao'],
};

export default function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = getCurrentUser();
  const menuItems = buildMenuItems(user?.role);
  const [collapsed, setCollapsed] = useState(false);
  const [openKeys, setOpenKeys] = useState(MENU_ANCESTOR_KEYS[location.pathname] || []);

  useEffect(() => {
    // Chuyen trang (kể ca bang Link trong menu) -> dam bao nhanh submenu chua route hien tai
    // luon o trang thai mo, khong tu dong dong - giu nguyen cac nhanh nguoi dung da tu mo khac.
    const ancestors = MENU_ANCESTOR_KEYS[location.pathname];
    if (ancestors) {
      setOpenKeys((prev) => Array.from(new Set([...prev, ...ancestors])));
    }

    // React Router chuyen trang bang client-side navigation khong tu cuon ve dau trang (khac
    // hanh vi trinh duyet thuong) - Sidebar hien co rat nhieu muc (nhom Ban hang toi 15 muc) nen
    // nguoi dung thuong phai cuon xuong sau de bam duoc muc con, sau khi bam se bi ket qua trang
    // moi hien ra ngay vi tri da cuon do thay vi tu dau. Tu cuon window ve dau moi lan doi route.
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  const breadcrumbItems = (BREADCRUMB_MAP[location.pathname] || []).map((label) => ({ title: label }));

  function handleLogout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login', { replace: true });
  }

  return (
    // BranchProvider mong o day (chi mount sau khi ProtectedRoute da xac nhan dang nhap) - tranh
    // lap lai dung bug "dong bang truoc login" vua sua o canWrite: neu dat o App.jsx (bao ca
    // trang /login), lan goi GET /branches dau tien se that bai vi chua co token va khong bao
    // gio tu dong thu lai sau khi dang nhap xong.
    <CompanyProvider>
    <BranchProvider>
      <Layout style={{ minHeight: '100vh' }}>
        <Sider breakpoint="lg" collapsed={collapsed} trigger={null} collapsible>
          <div style={{ color: '#fff', textAlign: 'center', padding: 16, fontWeight: 'bold', fontSize: 18 }}>
            {collapsed ? 'EQK' : 'ERP QLKHO'}
          </div>
          <Menu
            theme="dark"
            mode="inline"
            selectedKeys={[location.pathname]}
            openKeys={openKeys}
            onOpenChange={setOpenKeys}
            items={menuItems}
          />
        </Sider>
        <Layout>
          <Header style={{ background: '#fff', padding: 0, height: 'auto', lineHeight: 'normal' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '0 16px', height: 64 }}>
              <Button
                type="text"
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => setCollapsed(!collapsed)}
              />
              <BranchSelector />
              <div style={{ flex: 1 }} />
              <Space size={20}>
                <HeaderNotifications />
                <Avatar icon={<UserOutlined />} />
                {user?.fullName || user?.username || 'User'}
                <Button type="link" icon={<LogoutOutlined />} onClick={handleLogout}>
                  Đăng xuất
                </Button>
              </Space>
            </div>
            <div style={{ padding: '8px 16px', borderTop: '1px solid #f0f0f0' }}>
              <Breadcrumb items={breadcrumbItems} />
            </div>
          </Header>
          <Content style={{ margin: 16 }}>
            <HoNotice />
            <Outlet />
          </Content>
        </Layout>
      </Layout>
    </BranchProvider>
    </CompanyProvider>
  );
}
