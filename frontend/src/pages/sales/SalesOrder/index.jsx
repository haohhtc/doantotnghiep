import { useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { hasPermission } from '../../../utils/auth';
import { getTenantCode } from '../../../state/tenantStore';
import {
  Typography, Input, InputNumber, Button, Table, Tag, Space, Modal, Form, Select, Row, Col, Popconfirm, message, Tooltip,
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, TruckOutlined, StopOutlined, ThunderboltOutlined, UserOutlined } from '@ant-design/icons';
import TableToolbar from '../../../components/TableToolbar';
import axiosClient from '../../../api/axiosClient';
import { useBranch } from '../../../contexts/BranchContext';
import { fetchUomOptions, defaultUomId } from '../../../utils/uom';

const WS_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api').replace(/\/api\/?$/, '') + '/ws';

const { Title, Text } = Typography;

// Pre-order dua len dau vi la loai chinh dung tren web. Van-Sales (STANDARD, dat-giao ngay) bi
// disable tren web - se lam qua App Van-Sales rieng (chua lam), chi con hien de xem/sua don cu.
const ORDER_TYPE_OPTIONS = [
  { value: 'PRE_ORDER', label: 'Pre-order (đặt trước giao sau)' },
  { value: 'STANDARD', label: 'Đơn Van-Sales', disabled: true },
  { value: 'SAMPLE', label: 'Đơn hàng mẫu (miễn phí)' },
];

function orderTypeTag(type) {
  if (type === 'PRE_ORDER') return <Tag color="blue">Pre-order</Tag>;
  if (type === 'SAMPLE') return <Tag color="purple">Hàng mẫu</Tag>;
  return <Tag>Đơn Van-Sales</Tag>;
}

function statusTag(status) {
  if (status === 'CONFIRMED') return <Tag color="green">Đã duyệt</Tag>;
  if (status === 'CANCELLED') return <Tag color="red">Đã hủy</Tag>;
  return <Tag color="gold">Chờ xác nhận</Tag>;
}

// Dung rieng cho "Loc nang cao" (TableToolbar) - khong disabled STANDARD nhu ORDER_TYPE_OPTIONS
// (cai do chi chan TAO MOI tren web, van can loc duoc don Van-Sales CU da co san).
const STATUS_FILTER_OPTIONS = [
  { value: 'PENDING', label: 'Chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Đã duyệt' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];
const ORDER_TYPE_FILTER_OPTIONS = [
  { value: 'PRE_ORDER', label: 'Pre-order' },
  { value: 'STANDARD', label: 'Đơn Van-Sales' },
  { value: 'SAMPLE', label: 'Hàng mẫu' },
];

// Tra "Loai ghe tham" (Dung tuyen/Trai tuyen) tu lich route_master_outlet cua khach hang doi
// chieu voi ngay dat hang - Thu + Tuan cu the trong nam (ISO week, tu reset moi nam moi, xem
// V40__route_outlet_visit_weeks.sql) - xem tonghop.md Nhom 6.
const WEEKDAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
function isoWeekNumber(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}
function computeVisitType(routeInfo, dateStr) {
  if (!routeInfo || !routeInfo.branchId || !dateStr) return null;
  const date = new Date(dateStr);
  const weekdayKey = WEEKDAY_KEYS[date.getDay()];
  const weekNum = isoWeekNumber(date);
  const visitWeeks = (routeInfo.visitWeeks || '').split(',').map((s) => Number(s.trim())).filter(Boolean);
  return routeInfo[weekdayKey] && visitWeeks.includes(weekNum) ? 'ON_ROUTE' : 'OFF_ROUTE';
}

// Trang nay da noi API that (khong con mock) - xem backend/.../sales/controller/SalesOrderController.java.
// SALE-05: xac nhan (CONFIRMED) CHI duyet don, khong tu tao Don giao hang nua (V49) - 1 don hang
// gio co the tao NHIEU Don giao hang (giao nhieu dot), nguoi dung tu bam "+Tao don giao hang" o
// trang "Don giao hang" (/sales/delivery-orders) bao nhieu lan tuy y. Xuat hoa don cung chuyen
// sang lam o trang Don giao hang (chon dung 1 dot giao de xuat, co the tach nhieu hoa don).
// Nhom 6 (tonghop.md): validate Khach hang phai thuoc dung Chi nhanh dang chon o Header (suy ra
// tu tuyen cua khach, GET /api/customers/{id}/route-info) + tu dong tinh "Loai ghe tham".
export default function SalesOrderPage() {
  const { selectedBranch, selectedBranchId } = useBranch();
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  // Luoi chinh phan trang server-side (6000+ don, khong the load het 1 lan - xem loadOrders).
  // searchText go debounce 400ms truoc khi goi API (tranh goi lien tuc moi phim go).
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterValues, setFilterValues] = useState({});
  // Modal "Nguoi yeu cau" co luoi phan trang RIENG (khong dung chung "orders" cua luoi chinh - o
  // do chi la 1 trang dang xem, khong phai toan bo don) - xem loadRequesterOrders.
  const [requesterOrders, setRequesterOrders] = useState([]);
  const [requesterLoading, setRequesterLoading] = useState(false);
  const [requesterPagination, setRequesterPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [detailRows, setDetailRows] = useState([]);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [customerRouteInfo, setCustomerRouteInfo] = useState(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);
  const [massConfirming, setMassConfirming] = useState(false);
  const [requesterModalOpen, setRequesterModalOpen] = useState(false);
  const [uomOptions, setUomOptions] = useState([]);
  const [branchProducts, setBranchProducts] = useState([]);
  const [form] = Form.useForm();
  const [detailForm] = Form.useForm();

  // Giu rieng khach hang/dong SP cua don dang sua du no khac chi nhanh dang loc, tranh lap lai
  // bug mat label o Select (giong warehouseOptions ben duoi).
  const customerOptions = customers
    .filter((c) => c.id === editingOrder?.customer?.id || !selectedBranchId || c.branch?.id === selectedBranchId)
    .map((c) => ({ value: c.id, label: `${c.code} - ${c.name}` }));
  const orderType = Form.useWatch('orderType', form);
  // Kho xuat gio tu suy tu Khach hang (xem autoFillWarehouse) nen field bi khoa - options o day
  // chi can du de Select hien dung label cho gia tri da duoc gan (tu dong hoac cua don dang sua).
  const warehouseOptions = warehouses
    .filter((w) => w.id === editingOrder?.warehouse?.id || !selectedBranchId || w.branch?.id === selectedBranchId)
    .map((w) => ({ value: w.id, label: `${w.code} - ${w.name}` }));
  // Chi hien SP da duoc "Phan bo theo chi nhanh" (Item-Branch Assignment) cho dung chi nhanh dang
  // chon - giu rieng cac dong SP da co san trong don (du khac chi nhanh) de khong mat label.
  const branchProductIds = new Set(branchProducts.map((ib) => ib.product.id));
  const productOptions = products
    .filter((p) => !selectedBranchId || branchProductIds.has(p.id) || detailRows.some((d) => d.productId === p.id))
    .map((p) => ({ value: p.id, label: `${p.code} - ${p.name}` }));
  const visitType = computeVisitType(customerRouteInfo, Form.useWatch('docDate', form));
  const branchMismatch = customerRouteInfo?.branchId && selectedBranchId && customerRouteInfo.branchId !== selectedBranchId;
  // Tuyen + NVBH tu suy tu Khach hang + Ngay dat hang (xem fetchRouteInfo) - gio field bi khoa.
  // Giu rieng gia tri da luu cua don dang sua (escape hatch, giong warehouseOptions) vi don cu co
  // the khac voi ket qua tra lai theo ngay hom nay (NVBH doi theo thoi gian).
  const routeMasterOptions = [
    ...(editingOrder?.routeMaster ? [{ value: editingOrder.routeMaster.id, label: editingOrder.routeMaster.name }] : []),
    ...(customerRouteInfo?.routeMasterId
      ? [{ value: customerRouteInfo.routeMasterId, label: customerRouteInfo.routeMasterName }]
      : []),
  ];
  const salesmanOptions = [
    ...(editingOrder?.salesman ? [{ value: editingOrder.salesman.id, label: editingOrder.salesman.fullName }] : []),
    ...(customerRouteInfo?.salesmanId ? [{ value: customerRouteInfo.salesmanId, label: customerRouteInfo.salesmanName }] : []),
  ];

  function optionLabel(options, id) {
    return options.find((o) => o.value === id)?.label || '';
  }

  // Dung chung cho ca load don cu (CHI de hien thi Loai ghe tham/canh bao chi nhanh, KHONG ghi de
  // routeMasterId/salesmanId cua form) va cho nguoi dung tu doi Khach hang/Ngay dat hang (CO ghi de
  // - xem handleCustomerSelect/handleDocDateChange). Tra ve Promise de goi tiep sau khi co du lieu.
  function fetchRouteInfo(customerId, date) {
    setCustomerRouteInfo(null);
    if (!customerId) return Promise.resolve(null);
    return axiosClient
      .get(`/customers/${customerId}/route-info`, { params: { date } })
      .then(({ data }) => {
        setCustomerRouteInfo(data.data);
        return data.data;
      })
      .catch(() => {
        setCustomerRouteInfo(null);
        return null;
      });
  }

  // Khi NGUOI DUNG tu doi Khach hang (onChange cua Select) - tu suy lai Tuyen + NVBH TAI dung
  // Ngay dat hang dang chon, ghi vao form (khoa cung, khong cho chon tay).
  function handleCustomerSelect(customerId) {
    fetchRouteInfo(customerId, form.getFieldValue('docDate')).then((info) => {
      form.setFieldsValue({ routeMasterId: info?.routeMasterId, salesmanId: info?.salesmanId });
    });
    autoFillWarehouse(customerId, form.getFieldValue('orderType'));
  }

  // Khi NGUOI DUNG tu doi Ngay dat hang - NVBH co the doi theo (gan theo thoi gian trong
  // RouteSalesmanAssignment), Tuyen thi khong doi (gan co dinh theo Khach hang).
  function handleDocDateChange(dateStr) {
    const customerId = form.getFieldValue('customerId');
    if (!customerId) return;
    fetchRouteInfo(customerId, dateStr).then((info) => {
      form.setFieldsValue({ routeMasterId: info?.routeMasterId, salesmanId: info?.salesmanId });
    });
  }

  // Kho xuat khong con cho chon tay - tu suy tu Khach hang + Loai don: khach thuoc chi nhanh nao
  // thi xuat tu dung chi nhanh do, loai kho theo dung loai don (PRE_ORDER/SAMPLE -> Main, STANDARD
  // (Van-Sales) -> Van). Goi khi NGUOI DUNG tu doi Khach hang HOAC doi Loai don (xem
  // handleCustomerSelect/handleOrderTypeChange), KHONG goi khi mo lai don cu de sua (giu dung kho
  // da luu cua don do, xem openEditModal).
  function autoFillWarehouse(customerId, orderType) {
    if (!customerId) {
      form.setFieldsValue({ warehouseId: undefined });
      return;
    }
    const customer = customers.find((c) => c.id === customerId);
    const wantedType = orderType === 'STANDARD' ? 'VAN' : 'MAIN';
    const targetWarehouse = customer?.branch?.id
      ? warehouses.find((w) => w.branch?.id === customer.branch.id && w.warehouseType === wantedType)
      : null;
    if (!targetWarehouse) {
      const label = wantedType === 'VAN' ? 'Van' : 'chính (Main)';
      message.error(`Khách hàng này thuộc chi nhánh chưa có Kho ${label} - vui lòng cấu hình kho trước`);
      form.setFieldsValue({ warehouseId: undefined });
      return;
    }
    form.setFieldsValue({ warehouseId: targetWarehouse.id });
  }

  // Du lieu tham chieu cho cac Select trong modal (Khach hang/Kho/San pham) - tai 1 lan, khong
  // phu thuoc phan trang cua luoi chinh. Duoc cache nhe o axiosClient nen vao lai trang khong
  // phai cho lau.
  function loadReference() {
    Promise.all([axiosClient.get('/customers'), axiosClient.get('/warehouses'), axiosClient.get('/products')])
      .then(([customersRes, warehousesRes, productsRes]) => {
        setCustomers(customersRes.data.data);
        setWarehouses(warehousesRes.data.data);
        setProducts(productsRes.data.data);
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu tham chiếu'));
  }

  // Luoi chinh "Quan ly ban hang" - phan trang + loc server-side (goi API /sales-orders/search,
  // xem SalesOrderController). opts.resetToFirstPage=true dung khi doi bo loc (chi nhanh/tim kiem)
  // hoac sau khi tao don moi - don moi luon o dau vi sap xep moi nhat truoc. opts.page/pageSize/
  // search/branchId cho phep truyen gia tri MOI truc tiep (tranh doc state cu do setState bat
  // dong bo - vd Table.pagination.onChange hoac nut Tai lai).
  function loadOrders(opts = {}) {
    setLoading(true);
    const page = opts.resetToFirstPage ? 1 : opts.page ?? pagination.current;
    const pageSize = opts.pageSize ?? pagination.pageSize;
    const search = opts.search !== undefined ? opts.search : debouncedSearch;
    const branchId = opts.branchId !== undefined ? opts.branchId : selectedBranchId;
    const status = 'status' in opts ? opts.status : filterValues.status;
    const orderType = 'orderType' in opts ? opts.orderType : filterValues.orderType;
    axiosClient
      .get('/sales-orders/search', {
        params: {
          page: page - 1, size: pageSize, branchId: branchId || undefined, search: search || undefined,
          status: status || undefined, orderType: orderType || undefined,
        },
        skipCache: opts.skipCache,
      })
      .then(({ data }) => {
        setOrders(data.data.content);
        setPagination({ current: page, pageSize, total: data.data.totalElements });
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu đơn hàng'))
      .finally(() => setLoading(false));
  }

  // Modal "Nguoi yeu cau" - phan trang rieng, dung chung bo loc chi nhanh voi luoi chinh nhung
  // khong loc theo tu khoa dang go o luoi chinh.
  function loadRequesterOrders(page = 1, pageSize = requesterPagination.pageSize) {
    setRequesterLoading(true);
    axiosClient
      .get('/sales-orders/search', {
        params: { page: page - 1, size: pageSize, branchId: selectedBranchId || undefined },
      })
      .then(({ data }) => {
        setRequesterOrders(data.data.content);
        setRequesterPagination({ current: page, pageSize, total: data.data.totalElements });
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được danh sách người yêu cầu'))
      .finally(() => setRequesterLoading(false));
  }

  useEffect(() => {
    loadReference();
  }, []);

  useEffect(() => {
    if (requesterModalOpen) loadRequesterOrders(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requesterModalOpen]);

  // Go tim kiem debounce 400ms truoc khi anh huong toi API.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchText.trim()), 400);
    return () => clearTimeout(t);
  }, [searchText]);

  // Doi chi nhanh/tim kiem -> load lai tu trang 1. Doi trang/so dong moi trang -> goi truc tiep
  // trong onChange cua Table (khong qua effect, tranh doc state cu/goi 2 lan - xem pagination prop).
  useEffect(() => {
    loadOrders({ resetToFirstPage: true });
    setSelectedOrderIds([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBranchId, debouncedSearch, filterValues.status, filterValues.orderType]);

  // Realtime: don duoc tao/sua/xac nhan/huy/xoa o noi khac (App NVBH, tab/may khac) -> tu tai lai
  // trang dang xem (giu nguyen trang/bo loc), bo qua cache GET 2 phut. Gom cac tin den sat nhau
  // thanh 1 lan tai (vd xac nhan hang loat nhieu don).
  const loadOrdersRef = useRef(loadOrders);
  loadOrdersRef.current = loadOrders;
  const selectedBranchIdRef = useRef(selectedBranchId);
  selectedBranchIdRef.current = selectedBranchId;
  useEffect(() => {
    const REFRESH_EVENTS = ['ORDER_CREATED', 'ORDER_UPDATED', 'ORDER_CONFIRMED', 'ORDER_CANCELLED', 'ORDER_DELETED', 'VAN_SALE'];
    let timer = null;
    const client = new Client({
      webSocketFactory: () => new SockJS(WS_URL),
      reconnectDelay: 5000,
      onConnect: () => {
        client.subscribe('/topic/inventory', (msg) => {
          const { eventType, branchId, tenant } = JSON.parse(msg.body);
          if (tenant && tenant !== getTenantCode()) return;
          if (!REFRESH_EVENTS.includes(eventType)) return;
          if (branchId != null && selectedBranchIdRef.current != null && Number(branchId) !== selectedBranchIdRef.current) return;
          clearTimeout(timer);
          timer = setTimeout(() => loadOrdersRef.current({ skipCache: true }), 300);
        });
      },
    });
    client.activate();
    return () => {
      clearTimeout(timer);
      client.deactivate();
    };
  }, []);

  useEffect(() => {
    if (!selectedBranchId) { setBranchProducts([]); return; }
    axiosClient
      .get(`/branches/${selectedBranchId}/products`)
      .then(({ data }) => setBranchProducts(data.data))
      .catch(() => setBranchProducts([]));
  }, [selectedBranchId]);

  function openCreateModal() {
    // HO khong co kho/khach hang -> form dat don se khong co gi de chon. Nhac chon NPP truoc.
    if (selectedBranch?.isHo) {
      message.warning('Đang ở HO - Trụ sở chính. Hãy chọn NPP/chi nhánh ở thanh trên cùng để đặt đơn.');
      return;
    }
    setEditingOrder(null);
    form.resetFields();
    // Van-Sales (STANDARD) bi disable tren web nen mac dinh la Pre-order - xem ORDER_TYPE_OPTIONS.
    form.setFieldsValue({ docDate: new Date().toISOString().slice(0, 10), orderType: 'PRE_ORDER' });
    setDetailRows([]);
    setCustomerRouteInfo(null);
    setModalOpen(true);
  }

  // Don mau: don gia luon = 0 (mien phi) - ep lai cac dong da them khi doi sang SAMPLE. Kho xuat
  // tinh lai theo dung loai don moi (xem autoFillWarehouse) vi STANDARD/PRE_ORDER khac loai kho.
  function handleOrderTypeChange(type) {
    if (type === 'SAMPLE') {
      setDetailRows((prev) => prev.map((d) => ({ ...d, unitPrice: 0 })));
    }
    autoFillWarehouse(form.getFieldValue('customerId'), type);
  }

  function openEditModal(record) {
    setEditingOrder(record);
    form.setFieldsValue({
      docNumber: record.docNumber,
      docDate: record.docDate,
      customerId: record.customer?.id,
      warehouseId: record.warehouse?.id,
      orderType: record.orderType || 'STANDARD',
      deliveryDate: record.deliveryDate,
      remarks: record.remarks,
      // Giu dung Tuyen/NVBH da luu cua don nay, KHONG tu tinh lai theo ngay hom nay.
      routeMasterId: record.routeMaster?.id,
      salesmanId: record.salesman?.id,
    });
    setDetailRows(record.details.map((d) => ({ id: d.id, productId: d.product.id, uomId: d.uom?.id, uomName: d.uom?.name, quantity: d.quantity, unitPrice: d.unitPrice })));
    fetchRouteInfo(record.customer?.id, record.docDate);
    setModalOpen(true);
  }

  function handleDelete(record) {
    axiosClient
      .delete(`/sales-orders/${record.id}`)
      .then(() => {
        message.success('Đã xóa đơn hàng');
        loadOrders();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xóa thất bại'));
  }

  function handleConfirmOrder(record) {
    axiosClient
      .post(`/sales-orders/${record.id}/confirm`)
      .then(() => {
        // Xac nhan chi DUYET don (V49: khong tu tao Don giao hang, chua tru kho) - kho tru khi xac
        // nhan Don giao hang, xem backend SalesOrderService.confirm().
        message.success('Đã xác nhận đơn hàng. Vào "Đơn giao hàng" bấm + để tạo đơn giao và xuất kho.');
        loadOrders();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xác nhận thất bại'));
  }

  function handleCancelOrder(record) {
    axiosClient
      .post(`/sales-orders/${record.id}/cancel`)
      .then(() => {
        message.success('Đã hủy đơn hàng');
        loadOrders();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Hủy thất bại'));
  }

  // Mass Process Delivery: duyet hang loat cac don PENDING da chon (chi doi trang thai, khong
  // dung kho nua - xem V33) - goi lap lai API confirm cho tung don, bao loi rieng don nao that
  // bai ma khong chan cac don con lai.
  function handleMassConfirm() {
    setMassConfirming(true);
    const ids = [...selectedOrderIds];
    let successCount = 0;
    const failed = [];
    Promise.allSettled(ids.map((id) => axiosClient.post(`/sales-orders/${id}/confirm`)))
      .then((results) => {
        results.forEach((r, idx) => {
          if (r.status === 'fulfilled') {
            successCount += 1;
          } else {
            const order = orders.find((o) => o.id === ids[idx]);
            failed.push(`${order?.docNumber || ids[idx]}: ${r.reason?.response?.data?.message || 'Lỗi không xác định'}`);
          }
        });
        if (successCount > 0) message.success(`Đã xác nhận thành công ${successCount}/${ids.length} đơn hàng`);
        if (failed.length > 0) {
          Modal.error({ title: 'Một số đơn hàng xác nhận thất bại', content: <div>{failed.map((f) => <div key={f}>{f}</div>)}</div> });
        }
        setSelectedOrderIds([]);
        loadOrders();
      })
      .finally(() => setMassConfirming(false));
  }

  function handleAddDetailRow() {
    detailForm.resetFields();
    setUomOptions([]);
    setDetailModalOpen(true);
  }

  // Tra gia tu dong theo Bang gia loai SALE + DVT dang chon: customer.price_list_id -> branch.price_list_id
  // (qua kho xuat). Bang gia chi co gia 1 DVT thi backend tu quy doi sang DVT khac theo he so. Don mau
  // (SAMPLE) luon = 0. O gia bi khoa, khong tra duoc gia thi bao loi va khong them duoc dong.
  function lookupPrice(productId, uomId) {
    if (form.getFieldValue('orderType') === 'SAMPLE') {
      detailForm.setFieldsValue({ unitPrice: 0 });
      return;
    }
    detailForm.setFieldsValue({ unitPrice: undefined });
    const customerId = form.getFieldValue('customerId');
    const warehouseId = form.getFieldValue('warehouseId');
    const date = form.getFieldValue('docDate');
    axiosClient
      .get('/price-lists/lookup', { params: { productId, customerId, warehouseId, purpose: 'SALE', uomId, date } })
      .then(({ data }) => {
        if (data.data != null) detailForm.setFieldsValue({ unitPrice: data.data });
      })
      .catch((err) => {
        message.error(err.response?.data?.message || 'Không tra được giá bán cho sản phẩm này - vui lòng cấu hình bảng giá');
      });
  }

  async function handleProductSelect(productId) {
    const product = products.find((p) => p.id === productId);
    const options = await fetchUomOptions(product);
    setUomOptions(options);
    const uomId = defaultUomId(product, options);
    detailForm.setFieldsValue({ uomId });
    lookupPrice(productId, uomId);
  }

  function handleUomChange(uomId) {
    lookupPrice(detailForm.getFieldValue('productId'), uomId);
  }
  function handleSubmitDetailRow() {
    detailForm.validateFields().then((values) => {
      const uomName = uomOptions.find((o) => o.value === values.uomId)?.label;
      setDetailRows((prev) => [...prev, { id: Date.now(), ...values, uomName }]);
      setDetailModalOpen(false);
    });
  }

  function handleRemoveDetailRow(id) {
    setDetailRows((prev) => prev.filter((d) => d.id !== id));
  }

  function handleSubmit() {
    form.validateFields().then((values) => {
      if (detailRows.length === 0) {
        message.error('Đơn hàng phải có ít nhất 1 dòng sản phẩm');
        return;
      }
      if (branchMismatch) {
        message.error(
          `Khách hàng này thuộc chi nhánh "${customerRouteInfo.branchName}" - không thuộc chi nhánh "${selectedBranch?.name}" đang chọn ở Header`
        );
        return;
      }
      const payload = {
        ...values,
        deliveryDate: values.deliveryDate || null,
        details: detailRows.map((d) => ({ productId: d.productId, uomId: d.uomId, quantity: d.quantity, unitPrice: d.unitPrice })),
      };
      const request = editingOrder
        ? axiosClient.put(`/sales-orders/${editingOrder.id}`, payload)
        : axiosClient.post('/sales-orders', payload);
      request
        .then(() => {
          message.success(editingOrder ? 'Cập nhật thành công' : 'Tạo đơn hàng thành công');
          setModalOpen(false);
          loadOrders(editingOrder ? {} : { resetToFirstPage: true });
        })
        .catch((err) => message.error(err.response?.data?.message || 'Thao tác thất bại'));
    });
  }

  // Uoc tinh thue o Frontend (Nhom "Invoices" - tonghop.md muc 5): chi de xem truoc, KHONG luu gi
  // xuong DB - so lieu thue chinh thuc chi chot va luu that trong invoice_item luc "Xuat hoa don".
  function taxRateOf(productId) {
    const product = products.find((p) => p.id === productId);
    return product?.saleTaxGroup ? Number(product.saleTaxGroup.ratePercent) : 0;
  }

  // Cot "Tong tien" o luoi chinh: o.totalAmount tu Backend CHI la tien hang (xem
  // SalesOrderService.applyDto) - thue chi chinh thuc chot luc Xuat hoa don (dung thiet ke). De
  // khop voi "Tong cong uoc tinh" nguoi dung da thay luc tao don (tien hang + thue uoc tinh), cong
  // them thue uoc tinh ngay tai day tu chinh o.details (da EAGER san product.saleTaxGroup) - khong
  // doi gia tri luu that o Backend.
  function orderTotalWithTax(o) {
    return (o.details || []).reduce((sum, d) => {
      const base = Number(d.quantity || 0) * Number(d.unitPrice || 0);
      const rate = d.product?.saleTaxGroup ? Number(d.product.saleTaxGroup.ratePercent) : 0;
      return sum + base + (base * rate) / 100;
    }, 0);
  }

  // Don khong con PENDING (da duyet/da huy): Edit van mo duoc de XEM chi tiet, nhung khoa toan bo
  // form + an nut Luu/Them dong/Xoa dong - chi con "Dong" de thoat, tranh nham tuong sua duoc don
  // da chot (backend cung chan o SalesOrderService.requirePending() neu co goi PUT).
  const isReadOnly = (!!editingOrder && editingOrder.status !== 'PENDING') || !hasPermission('sales_order:edit');

  const totalQty = detailRows.reduce((sum, d) => sum + Number(d.quantity || 0), 0);
  const subtotalAmount = detailRows.reduce((sum, d) => sum + Number(d.quantity || 0) * Number(d.unitPrice || 0), 0);
  const estimatedTax = detailRows.reduce(
    (sum, d) => sum + (Number(d.quantity || 0) * Number(d.unitPrice || 0) * taxRateOf(d.productId)) / 100,
    0
  );
  const totalAmount = subtotalAmount + estimatedTax;

  const columns = [
    { title: 'Số đơn', dataIndex: 'docNumber', key: 'docNumber', width: 120, fixed: 'left' },
    { title: 'Ngày đặt hàng', dataIndex: 'docDate', key: 'docDate', width: 110 },
    { title: 'Khách hàng', key: 'customer', width: 160, ellipsis: true, render: (_, o) => o.customer?.name },
    { title: 'Loại đơn', dataIndex: 'orderType', key: 'orderType', width: 110, render: (t) => orderTypeTag(t) },
    { title: 'Kho xuất', key: 'warehouse', width: 180, ellipsis: true, render: (_, o) => o.warehouse?.name },
    {
      title: 'Ngày giao',
      key: 'deliveryDate',
      width: 110,
      // PRE_ORDER: deliveryDate la ngay hen giao sau, luu rieng. STANDARD/SAMPLE: ban kiem giao
      // ngay (Van-Sales) nen khong co deliveryDate rieng trong DB - ngay giao chinh la ngay dat
      // hang, khong phai "thieu du lieu".
      render: (_, o) => o.deliveryDate || o.docDate,
    },
    {
      title: 'Tổng tiền',
      key: 'totalAmount',
      width: 140,
      align: 'right',
      render: (_, o) => orderTotalWithTax(o).toLocaleString('vi-VN') + ' đ',
    },
    { title: 'Trạng thái', dataIndex: 'status', key: 'status', width: 110, render: (status) => statusTag(status) },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 160,
      fixed: 'right',
      render: (_, record) => {
        const isPending = record.status === 'PENDING';
        return (
          <Space>
            {hasPermission('sales_order:view') && <Button icon={<EditOutlined />} onClick={() => openEditModal(record)} />}
            {isPending && (
              <>
                {hasPermission('sales_order:confirm') && (
                  <Popconfirm
                    title="Xác nhận đơn hàng này?"
                    description='Đơn sẽ được duyệt (không thể sửa/hủy) - vào trang "Đơn giao hàng" bấm "+" để tạo đợt giao (có thể tạo nhiều đợt, mỗi đợt giao 1 phần).'
                    onConfirm={() => handleConfirmOrder(record)}
                  >
                    <Button icon={<TruckOutlined />} type="primary" ghost title="Xác nhận đơn hàng" />
                  </Popconfirm>
                )}
                {hasPermission('sales_order:cancel') && (
                  <Popconfirm title="Hủy đơn hàng này?" onConfirm={() => handleCancelOrder(record)}>
                    <Button icon={<StopOutlined />} />
                  </Popconfirm>
                )}
              </>
            )}
            {hasPermission('sales_order:delete') && (
              <Popconfirm title="Xóa đơn hàng này?" disabled={!isPending} onConfirm={() => handleDelete(record)}>
                <Button icon={<DeleteOutlined />} danger disabled={!isPending} />
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  // Mass Process Delivery: chi cho chon cac don PENDING (khong the xac nhan hang loat don da
  // xong/da huy) - xem tonghop.md.
  const rowSelection = {
    selectedRowKeys: selectedOrderIds,
    onChange: setSelectedOrderIds,
    getCheckboxProps: (record) => ({ disabled: record.status !== 'PENDING' }),
  };

  const detailColumns = [
    { title: 'Sản phẩm', key: 'product', render: (_, d) => optionLabel(productOptions, d.productId) },
    { title: 'ĐVT', dataIndex: 'uomName', key: 'uomName', render: (v) => v || '-' },
    { title: 'Số lượng', dataIndex: 'quantity', key: 'quantity' },
    { title: 'Đơn giá', dataIndex: 'unitPrice', key: 'unitPrice', render: (v) => v?.toLocaleString('vi-VN') + ' đ' },
    {
      title: 'Thành tiền',
      key: 'amount',
      render: (_, d) => (d.quantity * d.unitPrice).toLocaleString('vi-VN') + ' đ',
    },
    {
      title: 'Thuế (ước tính)',
      key: 'tax',
      render: (_, d) => `${taxRateOf(d.productId)}%`,
    },
    ...(isReadOnly
      ? []
      : [
          {
            title: '',
            key: 'actions',
            width: 60,
            render: (_, record) => (
              <Button size="small" icon={<DeleteOutlined />} danger onClick={() => handleRemoveDetailRow(record.id)} />
            ),
          },
        ]),
  ];

  return (
    <div>
      <Title level={3}>Quản lý bán hàng</Title>
      <TableToolbar
        searchValue={searchText}
        onSearchChange={setSearchText}
        searchPlaceholder="Tìm theo số đơn hoặc khách hàng..."
        onAdd={hasPermission('sales_order:create') ? openCreateModal : undefined}
        addTooltip="Thêm đơn hàng"
        onReload={() => {
          setSearchText('');
          setDebouncedSearch('');
          setSelectedOrderIds([]);
          loadOrders({ resetToFirstPage: true, search: '' });
        }}
        filters={[
          { name: 'status', label: 'Trạng thái', options: STATUS_FILTER_OPTIONS },
          { name: 'orderType', label: 'Loại đơn', options: ORDER_TYPE_FILTER_OPTIONS },
        ]}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        betweenReloadExport={
          <Tooltip title="Người yêu cầu / tạo đơn">
            <Button icon={<UserOutlined />} onClick={() => setRequesterModalOpen(true)} />
          </Tooltip>
        }
        beforeFilter={
          selectedOrderIds.length > 0 && (
            <Popconfirm
              title={`Xác nhận hàng loạt ${selectedOrderIds.length} đơn hàng đã chọn?`}
              description="Chỉ duyệt đơn, chưa xuất kho - đơn nào lỗi sẽ báo riêng, không chặn các đơn còn lại."
              onConfirm={handleMassConfirm}
            >
              <Button type="primary" icon={<ThunderboltOutlined />} loading={massConfirming}>
                Xác nhận hàng loạt ({selectedOrderIds.length})
              </Button>
            </Popconfirm>
          )
        }
      />

      <Table
        rowKey="id"
        rowSelection={rowSelection}
        columns={columns}
        dataSource={orders}
        loading={loading}
        // Dung so cu the thay vi 'max-content' - ket hop fixed:'right' o cot Thao tac, 'max-content'
        // tinh sai do rong vung cuon khien panel fixed de len cot ngay truoc no (Trang thai bi cat
        // mat, giong PrintedNote/index.jsx tung gap). 1250 = tong cac width cot (1200) + du.
        scroll={{ x: 1250 }}
        pagination={{
          current: pagination.current,
          pageSize: pagination.pageSize,
          total: pagination.total,
          showSizeChanger: true,
          showTotal: (total) => `${total} đơn hàng`,
          onChange: (page, pageSize) => {
            loadOrders({ page, pageSize });
            setSelectedOrderIds([]);
          },
        }}
      />

      <Modal
        title={
          editingOrder
            ? `${isReadOnly ? 'Xem' : 'Sửa'} đơn hàng ${editingOrder.docNumber}`
            : 'Thêm đơn hàng'
        }
        open={modalOpen}
        onOk={isReadOnly ? () => setModalOpen(false) : handleSubmit}
        onCancel={() => setModalOpen(false)}
        okText={isReadOnly ? 'Đóng' : 'Lưu'}
        cancelText="Hủy"
        cancelButtonProps={isReadOnly ? { style: { display: 'none' } } : undefined}
        width={800}
        destroyOnHidden
      >
        {isReadOnly && (
          <Text type="warning" style={{ display: 'block', marginBottom: 12 }}>
            Đơn hàng đã {editingOrder.status === 'CONFIRMED' ? 'được duyệt' : 'hủy'} - chỉ xem, không thể sửa.
          </Text>
        )}
        <Form form={form} layout="vertical" disabled={isReadOnly}>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Số đơn" name="docNumber" extra={editingOrder ? undefined : 'Để trống để tự sinh số'}>
                <Input disabled={!!editingOrder} placeholder="Tự sinh nếu để trống" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Ngày đặt hàng" name="docDate" rules={[{ required: true, message: 'Ngày đặt hàng không được để trống' }]}>
                <Input type="date" onChange={(e) => handleDocDateChange(e.target.value)} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                label="Loại đơn"
                name="orderType"
                rules={[{ required: true, message: 'Chọn loại đơn' }]}
                extra={orderType === 'STANDARD' ? 'Đơn Van-Sales (giao ngay) - tạo mới sẽ qua App Van-Sales (đang phát triển)' : undefined}
              >
                <Select options={ORDER_TYPE_OPTIONS} onChange={handleOrderTypeChange} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                label="Ngày giao hàng"
                name="deliveryDate"
                rules={[{ required: orderType === 'PRE_ORDER', message: 'Đơn Pre-order bắt buộc chọn Ngày giao hàng' }]}
              >
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Khách hàng" name="customerId" rules={[{ required: true, message: 'Khách hàng không được để trống' }]}>
                <Select
                  options={customerOptions}
                  placeholder="Chọn khách hàng"
                  onChange={handleCustomerSelect}
                  showSearch
                  optionFilterProp="label"
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                label="Kho xuất"
                name="warehouseId"
                rules={[{ required: true, message: 'Chọn khách hàng để tự xác định kho xuất' }]}
                extra="Tự động theo chi nhánh của khách hàng (Kho chính)"
              >
                <Select options={warehouseOptions} placeholder="Tự động khi chọn khách hàng" disabled />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Tuyến" name="routeMasterId" extra="Tự động theo khách hàng">
                <Select options={routeMasterOptions} placeholder="Khách hàng chưa gán tuyến" disabled />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="NV bán hàng" name="salesmanId" extra="Tự động theo tuyến + ngày đặt hàng">
                <Select options={salesmanOptions} placeholder="Tuyến chưa có NVBH tại ngày này" disabled />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="Ghi chú đơn hàng" name="remarks">
                <Input.TextArea rows={2} maxLength={500} showCount placeholder="Ghi chú thêm cho đơn hàng (nếu có)..." />
              </Form.Item>
            </Col>
          </Row>
          {(visitType || branchMismatch) && (
            <Space style={{ marginBottom: 16 }}>
              {visitType === 'ON_ROUTE' && <Tag color="green">Đúng tuyến</Tag>}
              {visitType === 'OFF_ROUTE' && <Tag color="orange">Trái tuyến</Tag>}
              {branchMismatch && (
                <Tag color="red">
                  Khách hàng thuộc chi nhánh "{customerRouteInfo.branchName}" - khác chi nhánh đang chọn "{selectedBranch?.name}"
                </Tag>
              )}
            </Space>
          )}
        </Form>

        <div style={{ marginTop: 8, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text strong>Chi tiết đơn hàng</Text>
          {!isReadOnly && (
            <Button size="small" icon={<PlusOutlined />} onClick={handleAddDetailRow}>
              Thêm dòng
            </Button>
          )}
        </div>
        <Table
          rowKey="id"
          size="small"
          columns={detailColumns}
          dataSource={detailRows}
          pagination={false}
          locale={{ emptyText: 'Không có dữ liệu' }}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 24, marginTop: 12 }}>
          <Text>
            Tổng số lượng: <Text strong>{totalQty.toLocaleString('vi-VN')}</Text>
          </Text>
          <Text>Tiền hàng: <Text strong>{subtotalAmount.toLocaleString('vi-VN')} đ</Text></Text>
          <Text>Thuế ước tính: <Text strong>{estimatedTax.toLocaleString('vi-VN')} đ</Text></Text>
          <Text>
            Tổng cộng ước tính: <Text strong>{totalAmount.toLocaleString('vi-VN')} đ</Text>
          </Text>
        </div>
        <Text type="secondary" style={{ fontSize: 12 }}>
          * Số liệu thuế chỉ là ước tính hiển thị trước, chốt chính thức khi bấm "Xuất hóa đơn" sau khi đơn đã xác nhận.
        </Text>
      </Modal>

      <Modal
        title="Thêm dòng sản phẩm"
        open={detailModalOpen}
        onOk={handleSubmitDetailRow}
        onCancel={() => setDetailModalOpen(false)}
        okText="Thêm"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form form={detailForm} layout="vertical">
          <Form.Item
            label="Sản phẩm"
            name="productId"
            rules={[{ required: true, message: 'Sản phẩm không được để trống' }]}
          >
            <Select
              options={productOptions}
              placeholder="Chọn sản phẩm"
              onChange={handleProductSelect}
            />
          </Form.Item>
          <Form.Item
            label="Đơn vị tính"
            name="uomId"
            extra={uomOptions.length === 0 ? 'Sản phẩm chưa có nhóm quy đổi - tính theo đơn vị cơ sở' : undefined}
          >
            <Select options={uomOptions} placeholder="Chọn đơn vị tính" disabled={uomOptions.length === 0} onChange={handleUomChange} />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label="Số lượng"
                name="quantity"
                rules={[{ required: true, message: 'Số lượng không được để trống' }]}
              >
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="Đơn giá"
                name="unitPrice"
                rules={[{ required: true, message: 'Chọn sản phẩm để tự lấy đơn giá theo bảng giá' }]}
                extra="Tự lấy theo bảng giá của khách hàng - không sửa tay được"
              >
                <InputNumber disabled min={0} step={1000} style={{ width: '100%' }} formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title="Người yêu cầu / tạo đơn"
        open={requesterModalOpen}
        onCancel={() => setRequesterModalOpen(false)}
        footer={<Button onClick={() => setRequesterModalOpen(false)}>Đóng</Button>}
        width={640}
        destroyOnHidden
      >
        <Table
          rowKey="id"
          size="small"
          dataSource={requesterOrders}
          loading={requesterLoading}
          pagination={{
            current: requesterPagination.current,
            pageSize: requesterPagination.pageSize,
            total: requesterPagination.total,
            onChange: (page, pageSize) => loadRequesterOrders(page, pageSize),
          }}
          columns={[
            { title: 'Số đơn', dataIndex: 'docNumber', key: 'docNumber' },
            { title: 'Trạng thái', dataIndex: 'status', key: 'status', render: (status) => statusTag(status) },
            {
              title: 'Người yêu cầu',
              key: 'createdBy',
              render: (_, o) => o.createdBy?.fullName || o.createdBy?.username || '-',
            },
          ]}
        />
      </Modal>
    </div>
  );
}
