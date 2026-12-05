import { useEffect, useMemo, useRef, useState } from 'react';
import { Typography, Table, message, notification } from 'antd';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import TableToolbar from '../../../components/TableToolbar';
import axiosClient from '../../../api/axiosClient';
import { useBranch } from '../../../contexts/BranchContext';
import { getTenantCode } from '../../../state/tenantStore';

// Realtime (yeu cau giang vien, xem dalam.md "Realtime"): App Van-Sale co giao dich moi (Ung/Tra
// hang, hoa don Van Sale) thi backend phat tin hieu qua WebSocket (xem config/WebSocketConfig.java
// + InventoryEventPublisher) - KHONG kem so lieu ton kho that, chi bao "co gi vua doi" + ten NVBH,
// trang nay nhan duoc thi tu goi lai loadData() + hien thong bao, khong can F5.
const EVENT_LABEL = {
  VAN_SALE: 'vừa tạo đơn Van Sale',
  ADVANCE: 'vừa tạo phiếu Ứng hàng',
  RETURN: 'vừa tạo phiếu Trả hàng',
};
const WS_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api').replace(/\/api\/?$/, '') + '/ws';

const { Title, Text } = Typography;

// Khop voi warehouse_type that trong DB (xem V2__master_data.sql, giong pages/warehouses).
const WHSE_TYPE_LABELS = { MAIN: 'Kho chính', VAN: 'Kho xe tải', DAMAGE: 'Kho hàng lỗi', CONSIGNMENT: 'Kho ký gửi' };
// Trang nay khong co "Trang thai" (khong phai chung tu) - loc theo Loai kho thay the.
const WAREHOUSE_TYPE_FILTER_OPTIONS = Object.entries(WHSE_TYPE_LABELS).map(([value, label]) => ({ value, label }));

// Trang nay da noi API that - xem backend/.../inventory/controller/StockController.java.
// Loc theo Chi nhanh dang chon o Header (BranchSelector): chi hien SP thuoc chi nhanh do (theo
// Item-Branch Assignment co san, GET /api/branches/{id}/products) x 3 kho cua chi nhanh do (GET
// /api/warehouses?branchId=), moi SP luon du 3 dong ke ca ton = 0 (khong co dong nao trong bang
// stock that vi chua tung phat sinh giao dich) - build cartesian o Frontend, khong sua backend.
// Cot "Kho" doi thanh "Loai kho" (warehouseType) thay vi ten kho cu the.
// Cot "Committed" khong co trong bang stock that - tinh song song bang tong SL cac dong
// sales_order PENDING/CONFIRMED chua giao xong (Don giao hang chua CLOSED) cung product+warehouse.
export default function InventoriesPage() {
  const { selectedBranchId, loading: branchLoading } = useBranch();
  const [branchProducts, setBranchProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [stockRows, setStockRows] = useState([]);
  const [pendingLines, setPendingLines] = useState([]);
  const [closedVanWarehouseIdByOrderId, setClosedVanWarehouseIdByOrderId] = useState({});
  const [searchText, setSearchText] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [loading, setLoading] = useState(true);

  function loadData() {
    if (!selectedBranchId) return;
    setLoading(true);
    // Luon bo qua cache GET (skipCache) cho trang nay - day la trang hien TON KHO SONG, phai
    // luon lay du lieu moi nhat moi lan loadData() duoc goi (bam "Lam moi" thu cong HOAC tu dong
    // qua Realtime WebSocket khi App di dong vua tao giao dich o THIET BI KHAC). Cache GET 2 phut
    // (xem api/axiosClient.js) chi tu xoa khi CHINH tab nay goi POST/PUT - khong biet duoc giao
    // dich xay ra o thiet bi khac, nen se tra ve du lieu cu neu khong bo qua cache o day.
    Promise.all([
      axiosClient.get(`/branches/${selectedBranchId}/products`, { skipCache: true }),
      axiosClient.get('/warehouses', { params: { branchId: selectedBranchId }, skipCache: true }),
      axiosClient.get('/stock', { skipCache: true }),
      // Endpoint nhe (5 cot, da loc san PENDING/CONFIRMED) thay cho tai toan bo /sales-orders -
      // entity SalesOrder co 7 quan he EAGER + 1 EAGER collection, GET toan bo ~6000+ don rat cham
      // (dung nguyen nhan lam cham man Don hang ban truoc day - xem SalesOrderRepository).
      axiosClient.get('/sales-orders/pending-committed-lines', { skipCache: true }),
      // 2 endpoint nhe (chi vai cot can thiet) thay cho tai toan bo Don giao hang/Hoa don (4000+
      // dong moi cai) - truoc day lam trang nay cham ro ret du backend da nhanh hon nhieu.
      axiosClient.get('/delivery-orders/closed-van-mapping', { skipCache: true }),
      axiosClient.get('/invoices/active-sales-order-ids', { skipCache: true }),
    ])
      .then(([productsRes, warehousesRes, stockRes, linesRes, vanMappingRes, activeInvoiceIdsRes]) => {
        setBranchProducts(productsRes.data.data);
        setWarehouses(warehousesRes.data.data);
        setStockRows(stockRes.data.data);
        // "Da dat hang" = don PENDING + CONFIRMED (da loc o backend), chua xuat Hoa don, con "giu
        // cho" o 1 trong 3 truong hop (khop AvailabilityService/sumCommittedBase o backend - sua V39):
        //  1) Con nam o kho nguon (Main) - chua co Don giao hang CLOSED.
        //  2) Dat thang tu kho Van (van sale truc tiep) - tinh den khi xuat Hoa don.
        //  3) Da co Don giao hang CLOSED -> hang da nam o kho Van do, van phai tinh la "giu cho"
        //     tai dung kho Van ay cho den khi xuat Hoa don (truoc day bi bo sot, hien 0 sai).
        // Chi tinh hoa don CON HIEU LUC (status != CANCELLED) - don co hoa don da Huy van phai tinh
        // la dang "giu cho" cho den khi xuat hoa don MOI thanh cong.
        const invoicedOrderIds = new Set(activeInvoiceIdsRes.data.data);
        const vanIdByOrderId = {};
        vanMappingRes.data.data.forEach((m) => { vanIdByOrderId[m.salesOrderId] = m.vanWarehouseId; });
        setClosedVanWarehouseIdByOrderId(vanIdByOrderId);
        setPendingLines(linesRes.data.data.filter((l) => !invoicedOrderIds.has(l.salesOrderId)));
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu tồn kho'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadData();
  }, [selectedBranchId]);

  // Ket noi WebSocket 1 lan khi mo trang - lang nghe /topic/inventory, nhan tin hieu thi hien
  // thong bao goc man hinh + tu goi lai loadData() (xem comment dau file). CHI xu ly tin hieu cua
  // DUNG Chi nhanh dang chon o Header (branchId backend dinh kem - xem InventoryEventPublisher) -
  // bo qua tin hieu cua chi nhanh khac, tranh hien toast/reload nham khi dang xem chi nhanh khac.
  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;
  const selectedBranchIdRef = useRef(selectedBranchId);
  selectedBranchIdRef.current = selectedBranchId;
  // STOCK_CHANGED (moi nghiep vu doi ton kho - xem StockService) + ORDER_* (doi cot "Da dat hang"):
  // tai lai im lang, khong hien toast. Gom cac tin den sat nhau (1 giao dich phat nhieu tin) thanh
  // 1 lan tai.
  useEffect(() => {
    let timer = null;
    const client = new Client({
      webSocketFactory: () => new SockJS(WS_URL),
      reconnectDelay: 5000,
      onConnect: () => {
        client.subscribe('/topic/inventory', (msg) => {
          const { eventType, employeeName, branchId, tenant } = JSON.parse(msg.body);
          if (tenant && tenant !== getTenantCode()) return;
          if (branchId != null && selectedBranchIdRef.current != null && Number(branchId) !== selectedBranchIdRef.current) return;
          if (EVENT_LABEL[eventType]) {
            notification.open({
              message: 'Cập nhật tồn kho',
              description: `${employeeName || 'NVBH'} ${EVENT_LABEL[eventType]}`,
              placement: 'topRight',
            });
          }
          clearTimeout(timer);
          timer = setTimeout(() => loadDataRef.current(), 300);
        });
      },
    });
    client.activate();
    return () => {
      clearTimeout(timer);
      client.deactivate();
    };
  }, []);

  // pendingLines co the toi ~3.000 dong toan he thong (chi loc theo chi nhanh/san pham luc hien
  // bang se qua cham neu quet lai tu dau cho TUNG o "Da dat hang") - gop san thanh 1 Map 1 lan moi
  // khi pendingLines/closedVanWarehouseIdByOrderId doi (useMemo), tung o chi tra cuu O(1).
  const committedMap = useMemo(() => {
    const map = new Map();
    pendingLines.forEach((l) => {
      const vanWarehouseId = closedVanWarehouseIdByOrderId[l.salesOrderId];
      const productId = l.productId;
      if (productId == null) return;
      const qty = Number(l.baseQuantity);
      const stillAtSourceMain = l.warehouseType !== 'VAN' && vanWarehouseId == null;
      const directVanSale = l.warehouseType === 'VAN';
      if (stillAtSourceMain || directVanSale) {
        const key = `${l.warehouseId}-${productId}`;
        map.set(key, (map.get(key) || 0) + qty);
      }
      if (vanWarehouseId != null) {
        const key = `${vanWarehouseId}-${productId}`;
        map.set(key, (map.get(key) || 0) + qty);
      }
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLines, closedVanWarehouseIdByOrderId]);

  function committedOf(productId, warehouseId) {
    return committedMap.get(`${warehouseId}-${productId}`) || 0;
  }

  // Cartesian San pham (thuoc chi nhanh) x Kho (thuoc chi nhanh) - moi SP luon du 3 dong.
  const rows = [];
  branchProducts.forEach(({ product }) => {
    warehouses.forEach((warehouse) => {
      const stock = stockRows.find((s) => s.product.id === product.id && s.warehouse.id === warehouse.id);
      rows.push({
        key: `${product.id}-${warehouse.id}`,
        product,
        warehouse,
        quantity: stock ? Number(stock.quantity) : 0,
      });
    });
  });

  const filteredRows = rows.filter((r) => {
    if (filterValues.warehouseType && r.warehouse.warehouseType !== filterValues.warehouseType) return false;
    const keyword = searchText.trim().toLowerCase();
    if (!keyword) return true;
    return r.product.code.toLowerCase().includes(keyword) || r.product.name.toLowerCase().includes(keyword);
  });

  const columns = [
    { title: 'Mã SP', dataIndex: ['product', 'code'], key: 'productCode' },
    { title: 'Tên SP', dataIndex: ['product', 'name'], key: 'productName' },
    { title: 'Loại kho', key: 'warehouseType', render: (_, r) => WHSE_TYPE_LABELS[r.warehouse.warehouseType] || r.warehouse.warehouseType },
    { title: 'Tồn thực tế', dataIndex: 'quantity', key: 'quantity', align: 'right', render: (v) => Number(v).toLocaleString('vi-VN') },
    {
      title: 'Đã đặt hàng',
      key: 'committed',
      align: 'right',
      render: (_, r) => committedOf(r.product.id, r.warehouse.id).toLocaleString('vi-VN'),
    },
    {
      title: 'Sẵn sàng bán',
      key: 'available',
      align: 'right',
      render: (_, r) => {
        const available = r.quantity - committedOf(r.product.id, r.warehouse.id);
        return <Text type={available < 0 ? 'danger' : undefined}>{available.toLocaleString('vi-VN')}</Text>;
      },
    },
  ];

  return (
    <div>
      <Title level={3}>Tồn kho</Title>
      <TableToolbar
        searchValue={searchText}
        onSearchChange={setSearchText}
        searchPlaceholder="Tìm theo mã hoặc tên sản phẩm..."
        onReload={loadData}
        filters={[{ name: 'warehouseType', label: 'Loại kho', options: WAREHOUSE_TYPE_FILTER_OPTIONS }]}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
      />

      <Table rowKey="key" columns={columns} dataSource={filteredRows} loading={loading || branchLoading} />
    </div>
  );
}
