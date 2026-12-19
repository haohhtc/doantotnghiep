import { useEffect, useMemo, useState } from 'react';
import { hasPermission } from '../../../utils/auth';
import {
  Typography, Input, InputNumber, Button, Table, Tag, Space, Modal, Form, Select, Row, Col, Popconfirm, message, Tooltip,
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, CheckOutlined, StopOutlined, UserOutlined, FileTextOutlined } from '@ant-design/icons';
import TableToolbar from '../../../components/TableToolbar';
import axiosClient from '../../../api/axiosClient';
import { useBranch } from '../../../contexts/BranchContext';

const { Title, Text } = Typography;

function statusTag(order) {
  if (order.status === 'CLOSED') return <Tag color="green">Đã giao</Tag>;
  if (order.status === 'CANCELLED') return <Tag color="red">Đã hủy</Tag>;
  const stockIssued = order.sourceStockIssued || !!order.vanWarehouse;
  return <Tag color="gold">{stockIssued ? 'Chờ giao (Đã xuất kho)' : 'Chờ giao'}</Tag>;
}

const STATUS_FILTER_OPTIONS = [
  { value: 'DRAFT', label: 'Chờ giao' },
  { value: 'CLOSED', label: 'Đã giao' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

// Khop y het nhan cua ORDER_TYPE_OPTIONS ben Don hang ban (xem pages/sales/SalesOrder/index.jsx).
function orderTypeLabel(type) {
  if (type === 'PRE_ORDER') return 'Pre-order (đặt trước giao sau)';
  if (type === 'SAMPLE') return 'Đơn hàng mẫu (miễn phí)';
  return 'Đơn Van-Sales';
}

// Tag mau - dung dung mau/nhan voi orderTypeTag ben Don hang ban (xem pages/sales/SalesOrder/
// index.jsx) de 2 trang hien thi dong nhat, giup phan biet nhanh ngay tren luoi.
function orderTypeTag(type) {
  if (type === 'PRE_ORDER') return <Tag color="blue">Pre-order</Tag>;
  if (type === 'SAMPLE') return <Tag color="purple">Hàng mẫu</Tag>;
  return <Tag>Đơn Van-Sales</Tag>;
}

// Don giao hang (DO) - tach rieng khoi Don hang ban (SO) theo dung chuoi DMS goc SO -> DO -> Xac
// nhan DO. Trang nay gop ca tao/sua/xoa lenh giao (chi khi con DRAFT) LAN Xac nhan giao hang (tru
// kho that, DRAFT -> CLOSED) - truoc day la 2 trang rieng, da gop lam 1 theo yeu cau nguoi dung -
// xem backend/.../sales/service/DeliveryOrderService.java.
export default function DeliveryOrderPage() {
  const { selectedBranchId } = useBranch();
  // Luoi chinh (hien thi) - phan trang server-side, chi chua dung 1 trang dang xem.
  const [deliveryOrders, setDeliveryOrders] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterValues, setFilterValues] = useState({});
  // invoices: CHI cua cac Don giao hang dang hien tren trang (dung de tinh "con lai chua xuat hoa
  // don" cho tung dong trong luoi) - tai lai moi khi doi trang, xem loadInvoicesForPage.
  const [invoices, setInvoices] = useState([]);
  // salesOrders/fullDeliveryOrders: du lieu TOAN BO, chi dung de TINH TOAN trong modal Tao/Sua
  // (vd "con lai chua giao" can quet het cac dot giao cu cua 1 don hang, khong phu thuoc trang
  // dang xem) - tai LUOI khi mo modal (xem loadComputationData), KHONG tai ngay luc vao trang.
  const [salesOrders, setSalesOrders] = useState([]);
  const [fullDeliveryOrders, setFullDeliveryOrders] = useState([]);
  const [computationLoaded, setComputationLoaded] = useState(false);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  // Modal "Nguoi xac nhan giao hang" - phan trang rieng (giong modal "Nguoi yeu cau" ben Don ban
  // hang) - khong dung chung "deliveryOrders" cua luoi chinh vi do chi la 1 trang dang xem.
  const [confirmedByOrders, setConfirmedByOrders] = useState([]);
  const [confirmedByLoading, setConfirmedByLoading] = useState(false);
  const [confirmedByPagination, setConfirmedByPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [detailRows, setDetailRows] = useState([]);
  const [confirmingId, setConfirmingId] = useState(null);
  const [confirmedByModalOpen, setConfirmedByModalOpen] = useState(false);
  const [invoicingOrder, setInvoicingOrder] = useState(null);
  const [invoiceRows, setInvoiceRows] = useState([]);
  const [form] = Form.useForm();

  const warehouseOptions = warehouses.map((w) => ({ value: w.id, label: `${w.code} - ${w.name}` }));
  const productOptions = products.map((p) => ({ value: p.id, label: `${p.code} - ${p.name}` }));

  // V49: 1 Don hang ban co the tao NHIEU Don giao hang (giao nhieu dot) - khong con loai bo don
  // "da co DGH" nhu truoc, thay bang tinh CON LAI chua giao theo tung san pham (xem
  // remainingBaseByProduct), chi loai don da giao HET (khong con gi de tao them).
  function remainingBaseByProduct(order, excludeDeliveryOrderId) {
    const orderedByProduct = {};
    order.details.forEach((d) => {
      // Don RAT CU (truoc V36, d.uom = NULL) chua tung duoc tinh base_quantity (dang luu 0 trong
      // DB) - dung quantity thay the (coi nhu he so 1, dung quy uoc da chot: "đơn/dòng cũ không có
      // ĐVT coi như hệ số 1"), neu khong moi don cu se luon bi tinh "da dat = 0", khien don do bi
      // AN khoi danh sach chon khi tao Don giao hang moi (xem availableSalesOrders).
      const baseQty = d.uom == null ? Number(d.quantity) : Number(d.baseQuantity);
      orderedByProduct[d.product.id] = (orderedByProduct[d.product.id] || 0) + baseQty;
    });
    const deliveredByProduct = {};
    fullDeliveryOrders.forEach((d) => {
      if (d.salesOrder.id !== order.id || d.status === 'CANCELLED' || d.id === excludeDeliveryOrderId) return;
      d.items.forEach((item) => {
        deliveredByProduct[item.product.id] = (deliveredByProduct[item.product.id] || 0) + Number(item.baseQuantity);
      });
    });
    const remaining = {};
    Object.keys(orderedByProduct).forEach((pid) => {
      remaining[pid] = orderedByProduct[pid] - (deliveredByProduct[pid] || 0);
    });
    return remaining;
  }

  // Nang (6.000+ don hang ban x 4.500+ don giao hang toan he thong) - KHONG duoc tinh lai moi lan
  // component render (vd moi lan go Ghi chu/doi so luong trong modal), chi tinh lai khi du lieu
  // goc thuc su doi (salesOrders/fullDeliveryOrders/chi nhanh dang chon) - neu khong se giat/lag
  // moi lan mo modal Sua (phat hien qua bao cao nguoi dung).
  const availableSalesOrders = useMemo(
    () =>
      salesOrders.filter((o) => {
        if (o.status !== 'CONFIRMED') return false;
        if (selectedBranchId && o.warehouse?.branch?.id !== selectedBranchId) return false;
        const remaining = remainingBaseByProduct(o, null);
        return Object.values(remaining).some((v) => v > 0.0001);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [salesOrders, fullDeliveryOrders, selectedBranchId]
  );
  // Khi sua DO da co, Don hang ban cua no bi loai khoi availableSalesOrders (vi da "used") nen
  // phai them rieng option cua chinh no vao, khong thi Select khong tra duoc label va hien thang ID so.
  const editingSalesOrderOption = editingOrder
    ? { value: editingOrder.salesOrder.id, label: `${editingOrder.salesOrder.docNumber} - ${editingOrder.salesOrder.customer?.name || ''}` }
    : null;
  const salesOrderOptions = [
    ...availableSalesOrders.map((o) => ({ value: o.id, label: `${o.docNumber} - ${o.customer?.name || ''}` })),
    ...(editingSalesOrderOption ? [editingSalesOrderOption] : []),
  ];
  // Don hang ban dang duoc chon (tao moi: theo dung Select dang chon; sua don cu: luon la don goc
  // cua chinh no) - dung de hien lai cac truong tham khao (Loai don, Ngay dat, Ngay giao, Khach
  // hang, Tuyen, NVBH...) y het ben Don hang ban, KHONG luu/gui lai len server - chi la man anh
  // cua du lieu da chot san tren Don hang ban goc.
  const watchedSalesOrderId = Form.useWatch('salesOrderId', form);
  const selectedSalesOrder = useMemo(
    () => editingOrder?.salesOrder || salesOrders.find((o) => o.id === watchedSalesOrderId) || null,
    [editingOrder, salesOrders, watchedSalesOrderId]
  );
  // Chi con DRAFT moi sua that duoc - cac trang thai khac (CLOSED/CANCELLED) mo CUNG 1 modal nay
  // nhung o che do chi xem, giong het pattern Don hang ban (xem pages/sales/SalesOrder/index.jsx).
  const isReadOnly = (!!editingOrder && (editingOrder.status !== 'DRAFT' || editingOrder.sourceStockIssued || !!editingOrder.vanWarehouse)) || !hasPermission('delivery_order:edit');

  function optionLabel(options, id) {
    return options.find((o) => o.value === id)?.label || '';
  }

  // Don RAT CU (truoc V36, ca Don hang ban goc lan Don giao hang deu chua tung co DVT - xem ghi
  // chu "DO-CU" trong load...) khong co gi de lay lai DVT that su - hien DVT ban mac dinh cua san
  // pham (uu tien saleUom, giu dung thu tu uu tien voi utils/uom.js:defaultUomId) thay vi de trong,
  // de nguoi dung van thay 1 don vi hop ly thay vi "-" vo nghia.
  function fallbackUomName(productId) {
    const product = products.find((p) => p.id === productId);
    return product?.saleUom?.name || product?.inventoryUom?.name || '';
  }

  // Du lieu tham chieu nho (kho/san pham) - tai 1 lan luc vao trang.
  function loadReference() {
    Promise.all([axiosClient.get('/warehouses'), axiosClient.get('/products')])
      .then(([whRes, prodRes]) => {
        setWarehouses(whRes.data.data);
        setProducts(prodRes.data.data);
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu tham chiếu'));
  }

  // Luoi chinh - phan trang + loc server-side, sau do tai RIENG hoa don cua dung cac don giao hang
  // dang hien tren trang (khong tai het 4000+ hoa don) de tinh "con lai chua xuat hoa don".
  function loadDeliveryOrders(opts = {}) {
    setLoading(true);
    const page = opts.resetToFirstPage ? 1 : opts.page ?? pagination.current;
    const pageSize = opts.pageSize ?? pagination.pageSize;
    const search = opts.search !== undefined ? opts.search : debouncedSearch;
    const branchId = opts.branchId !== undefined ? opts.branchId : selectedBranchId;
    const status = 'status' in opts ? opts.status : filterValues.status;
    axiosClient
      .get('/delivery-orders/search', {
        params: {
          page: page - 1, size: pageSize, branchId: branchId || undefined, search: search || undefined,
          status: status || undefined,
        },
      })
      .then(({ data }) => {
        const content = data.data.content;
        setDeliveryOrders(content);
        setPagination({ current: page, pageSize, total: data.data.totalElements });
        const ids = content.map((d) => d.id);
        if (ids.length === 0) { setInvoices([]); return; }
        return axiosClient.get('/invoices', { params: { deliveryOrderIds: ids.join(',') } }).then(({ data: invData }) => {
          setInvoices(invData.data);
        });
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu đơn giao hàng'))
      .finally(() => setLoading(false));
  }

  // Du lieu TOAN BO (sales-orders + delivery-orders khong phan trang) chi can khi mo modal Tao/Sua
  // (tinh "con lai chua giao" phai quet het cac dot giao cu, khong phu thuoc trang dang xem) - tai
  // lan dau tien mo modal, cache nhe o axiosClient nen mo lai khong phai cho lau.
  function loadComputationData() {
    Promise.all([axiosClient.get('/sales-orders'), axiosClient.get('/delivery-orders')])
      .then(([soRes, doRes]) => {
        setSalesOrders(soRes.data.data);
        setFullDeliveryOrders(doRes.data.data);
        setComputationLoaded(true);
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu tính toán'));
  }

  // Dung sau moi thao tac tao/sua/xoa/duyet/huy - lam moi ca luoi hien thi LAN du lieu tinh toan
  // (vi 2 cai co the anh huong lan nhau, vd xoa 1 dot giao se doi "con lai chua giao" cua don khac).
  function refreshAfterMutation(loadOrdersOpts = {}) {
    loadDeliveryOrders(loadOrdersOpts);
    loadComputationData();
  }

  useEffect(() => {
    loadReference();
    // Tai nen (khong chan loading cua luoi chinh) ngay sau khi vao trang - den luc nguoi dung bam
    // Tao/Sua thi hau het da co san roi (xem loadComputationData).
    loadComputationData();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchText.trim()), 400);
    return () => clearTimeout(t);
  }, [searchText]);

  useEffect(() => {
    loadDeliveryOrders({ resetToFirstPage: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBranchId, debouncedSearch, filterValues.status]);

  function loadConfirmedByOrders(page = 1, pageSize = confirmedByPagination.pageSize) {
    setConfirmedByLoading(true);
    axiosClient
      .get('/delivery-orders/search', { params: { page: page - 1, size: pageSize, branchId: selectedBranchId || undefined } })
      .then(({ data }) => {
        setConfirmedByOrders(data.data.content);
        setConfirmedByPagination({ current: page, pageSize, total: data.data.totalElements });
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được danh sách người xác nhận'))
      .finally(() => setConfirmedByLoading(false));
  }

  useEffect(() => {
    if (confirmedByModalOpen) loadConfirmedByOrders(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmedByModalOpen]);

  function openCreateModal() {
    setEditingOrder(null);
    form.resetFields();
    form.setFieldsValue({ docDate: new Date().toISOString().slice(0, 10) });
    setDetailRows([]);
    setModalOpen(true);
  }

  function openEditModal(record) {
    setEditingOrder(record);
    form.setFieldsValue({
      docNumber: record.docNumber,
      docDate: record.docDate,
      salesOrderId: record.salesOrder.id,
      warehouseId: record.warehouse.id,
      remarks: record.remarks,
    });
    // Don gia chi de XEM (khong luu o DeliveryOrderItem) - lay lai tu dung dong trong Don hang ban
    // goc theo San pham+DVT, giong cach handleSalesOrderSelect lam. "Con lai" tinh LOAI TRU chinh
    // DGH dang sua (excludeDeliveryOrderId) de khong tu tru nham voi chinh so luong cua no.
    const remaining = remainingBaseByProduct(record.salesOrder, record.id);
    setDetailRows(
      record.items.map((d) => {
        // Khop CHINH XAC San pham+DVT truoc; don RAT CU (truoc V36, sd.uom = NULL vi chua tung co
        // DVT) thi roi lai khop THEO SAN PHAM thoi (coi nhu he so 1, dung quy uoc da chot o
        // tonghop.md "Đơn/dòng cũ (không có ĐVT) coi như hệ số 1") - neu khong se khong khop duoc
        // gi ca (sd.uom=NULL != d.uom co gia tri), hien "undefined đ" sai thay vi dung gia (vd 0đ
        // cua don hang mau) cua don hang goc.
        const soLinesSameProduct = record.salesOrder.details?.filter((sd) => sd.product.id === d.product.id) || [];
        const soLine =
          soLinesSameProduct.find((sd) => (sd.uom?.id || null) === (d.uom?.id || null)) ||
          soLinesSameProduct.find((sd) => sd.uom == null);
        const factor = soLine && Number(soLine.quantity) > 0 ? Number(soLine.baseQuantity) / Number(soLine.quantity) : 1;
        const remainingInUom = factor > 0 ? (remaining[d.product.id] || 0) / factor : (remaining[d.product.id] || 0);
        return {
          id: d.id,
          productId: d.product.id,
          uomId: d.uom?.id,
          uomName: d.uom?.name,
          quantity: d.quantity,
          remainingQty: Math.max(0, Math.round(remainingInUom * 1000) / 1000),
          unitPrice: soLine?.unitPrice,
          note: d.note,
        };
      })
    );
    setModalOpen(true);
  }

  // Con lai (don vi co so) CHUA xuat hoa don cua tung san pham trong 1 dot giao hang da Xac nhan -
  // V49: 1 dot giao co the tach thanh nhieu hoa don, nen phai tru di tong da xuat o cac hoa don
  // dang hoat dong (khong CANCELLED) cua CHINH dot giao do.
  function remainingToInvoiceBaseByProduct(deliveryOrder) {
    const deliveredByProduct = {};
    deliveryOrder.items.forEach((item) => {
      deliveredByProduct[item.product.id] = (deliveredByProduct[item.product.id] || 0) + Number(item.baseQuantity);
    });
    const invoicedByProduct = {};
    invoices.forEach((inv) => {
      if (inv.deliveryOrder?.id !== deliveryOrder.id || inv.status === 'CANCELLED') return;
      inv.items.forEach((item) => {
        invoicedByProduct[item.product.id] = (invoicedByProduct[item.product.id] || 0) + Number(item.baseQuantity ?? 0);
      });
    });
    const remaining = {};
    Object.keys(deliveredByProduct).forEach((pid) => {
      remaining[pid] = deliveredByProduct[pid] - (invoicedByProduct[pid] || 0);
    });
    return remaining;
  }

  function hasRemainingToInvoice(deliveryOrder) {
    return Object.values(remainingToInvoiceBaseByProduct(deliveryOrder)).some((v) => v > 0.0001);
  }

  // Mo modal Xuat hoa don cho DUNG dot giao hang nay - mac dinh dien san "con lai chua xuat hoa
  // don" (co the sua xuong neu chi muon xuat 1 phan - V49, cho phep tach nhieu hoa don cho cung
  // 1 dot giao).
  function openInvoiceModal(record) {
    const remaining = remainingToInvoiceBaseByProduct(record);
    const rows = record.items
      .map((item) => {
        const factor = Number(item.quantity) > 0 ? Number(item.baseQuantity) / Number(item.quantity) : 1;
        const remainingBase = remaining[item.product.id] || 0;
        const remainingInUom = factor > 0 ? remainingBase / factor : remainingBase;
        const qty = Math.max(0, Math.round(remainingInUom * 1000) / 1000);
        return {
          id: item.id,
          productId: item.product.id,
          uomId: item.uom?.id,
          uomName: item.uom?.name,
          quantity: qty,
          remainingQty: qty,
        };
      })
      .filter((r) => r.remainingQty > 0.0001);
    if (rows.length === 0) {
      message.info('Đợt giao hàng này đã xuất hóa đơn hết, không còn gì để xuất thêm.');
      return;
    }
    setInvoiceRows(rows);
    setInvoicingOrder(record);
  }

  function handleInvoiceRowQuantityChange(id, value) {
    setInvoiceRows((prev) => prev.map((r) => (r.id === id ? { ...r, quantity: value } : r)));
  }

  function handleConfirmInvoice() {
    const nonZeroRows = invoiceRows.filter((r) => Number(r.quantity) > 0);
    if (nonZeroRows.length === 0) {
      message.error('Chọn ít nhất 1 dòng sản phẩm với số lượng lớn hơn 0');
      return;
    }
    const payload = {
      deliveryOrderId: invoicingOrder.id,
      items: nonZeroRows.map((r) => ({ productId: r.productId, uomId: r.uomId, quantity: r.quantity })),
    };
    axiosClient
      .post('/invoices', payload)
      .then(({ data }) => {
        message.success(`Đã xuất hóa đơn ${data.data.invoiceNumber}`);
        setInvoicingOrder(null);
        refreshAfterMutation();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xuất hóa đơn thất bại'));
  }

  // Chon Don hang ban goc -> tu dong dien San pham + kho xuat + so luong CON LAI chua giao (khong
  // phai nguyen so luong da dat nhu truoc - V49, vi don co the da giao 1 phan o cac dot truoc) +
  // Don gia (chi de xem), cho sua lai so luong truoc khi Luu neu dot nay giao it hon con lai.
  function handleSalesOrderSelect(salesOrderId) {
    const order = salesOrders.find((o) => o.id === salesOrderId);
    if (!order) return;
    form.setFieldsValue({ warehouseId: order.warehouse?.id });
    const remaining = remainingBaseByProduct(order, null);
    setDetailRows(
      order.details
        .map((d) => {
          const factor = Number(d.quantity) > 0 ? Number(d.baseQuantity) / Number(d.quantity) : 1;
          const remainingInUom = factor > 0 ? (remaining[d.product.id] || 0) / factor : (remaining[d.product.id] || 0);
          const qty = Math.max(0, Math.round(remainingInUom * 1000) / 1000);
          return {
            id: d.id,
            productId: d.product.id,
            uomId: d.uom?.id,
            uomName: d.uom?.name,
            quantity: qty,
            remainingQty: qty,
            unitPrice: d.unitPrice,
          };
        })
        .filter((d) => d.remainingQty > 0.0001)
    );
  }

  function handleQuantityChange(id, value) {
    setDetailRows((prev) => prev.map((r) => (r.id === id ? { ...r, quantity: value } : r)));
  }

  function handleDelete(record) {
    axiosClient
      .delete(`/delivery-orders/${record.id}`)
      .then(() => {
        message.success('Đã xóa đơn giao hàng');
        refreshAfterMutation();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xóa thất bại'));
  }

  function handleCancel(record) {
    axiosClient
      .post(`/delivery-orders/${record.id}/cancel`)
      .then(({ data }) => {
        message.success(data.data.salesOrder?.status === 'PENDING'
          ? 'Đã hủy đơn giao. Đơn bán đã trở về "Chờ xác nhận".'
          : 'Đã hủy đợt giao hàng.');
        refreshAfterMutation();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Hủy thất bại'));
  }

  // Xac nhan giao hang (DRAFT -> CLOSED) - gop tu trang "Xac nhan giao hang" cu theo yeu cau nguoi
  // dung, dung lai nguyen API /delivery-orders/{id}/confirm da co san.
  function handleConfirm(record) {
    setConfirmingId(record.id);
    axiosClient
      .post(`/delivery-orders/${record.id}/confirm`)
      .then(() => {
        message.success('Đã xác nhận giao hàng');
        refreshAfterMutation();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xác nhận thất bại'))
      .finally(() => setConfirmingId(null));
  }

  function handleSubmit() {
    form.validateFields().then((values) => {
      const nonZeroRows = detailRows.filter((d) => Number(d.quantity) > 0);
      if (nonZeroRows.length === 0) {
        message.error('Đơn giao hàng phải có ít nhất 1 dòng sản phẩm với số lượng lớn hơn 0');
        return;
      }
      const payload = {
        ...values,
        items: nonZeroRows.map((d) => ({ productId: d.productId, uomId: d.uomId, quantity: d.quantity })),
      };
      const request = editingOrder
        ? axiosClient.put(`/delivery-orders/${editingOrder.id}`, payload)
        : axiosClient.post('/delivery-orders', payload);
      request
        .then(() => {
          message.success(editingOrder ? 'Cập nhật thành công' : 'Tạo đơn giao hàng thành công');
          setModalOpen(false);
          refreshAfterMutation(editingOrder ? {} : { resetToFirstPage: true });
        })
        .catch((err) => message.error(err.response?.data?.message || 'Thao tác thất bại'));
    });
  }

  const columns = [
    { title: 'Số đơn giao', dataIndex: 'docNumber', key: 'docNumber' },
    { title: 'Ngày lập', dataIndex: 'docDate', key: 'docDate' },
    { title: 'Đơn hàng bán', key: 'salesOrder', render: (_, r) => r.salesOrder?.docNumber },
    { title: 'Khách hàng', key: 'customer', render: (_, r) => r.salesOrder?.customer?.name },
    { title: 'Loại đơn', key: 'orderType', render: (_, r) => orderTypeTag(r.salesOrder?.orderType) },
    { title: 'Kho xuất', key: 'warehouse', render: (_, r) => r.warehouse?.name },
    { title: 'Trạng thái', dataIndex: 'status', key: 'status', render: (_, order) => statusTag(order) },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_, record) => {
        const isDraft = record.status === 'DRAFT';
        const stockIssued = record.sourceStockIssued || !!record.vanWarehouse;
        const canDelete = isDraft && !stockIssued;
        return (
          <Space>
            {isDraft && hasPermission('delivery_order:confirm') && (
              <Popconfirm
                title="Xác nhận đã giao hàng này?"
                description={stockIssued ? "Xác nhận đơn đã giao cho khách hàng." : "Xác nhận giao hàng và trừ số lượng đã giao tại kho xuất."}
                onConfirm={() => handleConfirm(record)}
              >
                <Button icon={<CheckOutlined />} type="primary" ghost loading={confirmingId === record.id} />
              </Popconfirm>
            )}
            {record.status === 'CLOSED' && hasRemainingToInvoice(record) && hasPermission('invoice:create') && (
              <Button icon={<FileTextOutlined />} title="Xuất hóa đơn" onClick={() => openInvoiceModal(record)} />
            )}
            {/* Chi 1 nut duy nhat, luon mo duoc (khong con disabled/tach rieng nut Xem) - giong het
                Don hang ban: con DRAFT thi Sua that, khong thi tu dong chuyen sang che do chi xem
                trong CUNG modal nay (xem isReadOnly). */}
            {hasPermission('delivery_order:view') && <Button icon={<EditOutlined />} onClick={() => openEditModal(record)} />}
            {hasPermission('delivery_order:delete') && (
              <Popconfirm title="Xóa đơn giao hàng này?" disabled={!canDelete} onConfirm={() => handleDelete(record)}>
                <Button icon={<DeleteOutlined />} danger disabled={!canDelete} />
              </Popconfirm>
            )}
            {hasPermission('delivery_order:cancel') && (
              <Popconfirm
                title="Hủy đợt giao hàng này?"
                description={
                  record.sourceStockIssued || (record.vanWarehouse && record.warehouse?.id !== record.vanWarehouse.id)
                    ? 'Hàng sẽ được chuyển về kho xuất. Đơn bán trở về “Chờ xác nhận” sau khi hủy đợt giao cuối cùng.'
                    : 'Đơn bán trở về “Chờ xác nhận” sau khi hủy đợt giao cuối cùng.'
                }
                disabled={record.status === 'CANCELLED'}
                onConfirm={() => handleCancel(record)}
              >
                <Button icon={<StopOutlined />} danger disabled={record.status === 'CANCELLED'} />
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  // Uoc tinh thue o Frontend - chi de xem truoc, KHONG luu gi xuong DB, giong y het Don hang ban
  // (tonghop.md muc 5) - so lieu thue chinh thuc chi chot that luc "Xuat hoa don".
  function taxRateOf(productId) {
    const product = products.find((p) => p.id === productId);
    return product?.saleTaxGroup ? Number(product.saleTaxGroup.ratePercent) : 0;
  }

  const totalQty = detailRows.reduce((sum, d) => sum + Number(d.quantity || 0), 0);
  const subtotalAmount = detailRows.reduce((sum, d) => sum + Number(d.quantity || 0) * Number(d.unitPrice || 0), 0);
  const estimatedTax = detailRows.reduce(
    (sum, d) => sum + (Number(d.quantity || 0) * Number(d.unitPrice || 0) * taxRateOf(d.productId)) / 100,
    0
  );
  const totalAmount = subtotalAmount + estimatedTax;

  const detailColumns = [
    { title: 'Sản phẩm', key: 'product', render: (_, d) => optionLabel(productOptions, d.productId) },
    { title: 'ĐVT', dataIndex: 'uomName', key: 'uomName', render: (v, d) => v || fallbackUomName(d.productId) || '-' },
    // Chi con y nghia luc con SUA duoc (gioi han toi da duoc nhap cho DUNG dong nay) - khi da
    // CLOSED/CANCELLED (isReadOnly) khong con sua duoc nua nen an di, tranh hieu nham la don con
    // "no hang" (nguoi dung bao loi, xem dalam.md).
    ...(isReadOnly ? [] : [{ title: 'Còn lại chưa giao', dataIndex: 'remainingQty', key: 'remainingQty', align: 'right' }]),
    {
      title: 'Số lượng giao đợt này',
      key: 'quantity',
      render: (_, d) => (
        <InputNumber
          min={0}
          max={d.remainingQty}
          value={d.quantity}
          onChange={(v) => handleQuantityChange(d.id, v)}
          disabled={isReadOnly}
          style={{ width: '100%' }}
        />
      ),
    },
    { title: 'Đơn giá', dataIndex: 'unitPrice', key: 'unitPrice', render: (v) => v?.toLocaleString('vi-VN') + ' đ' },
    {
      title: 'Thành tiền',
      key: 'amount',
      render: (_, d) => (Number(d.quantity || 0) * Number(d.unitPrice || 0)).toLocaleString('vi-VN') + ' đ',
    },
    {
      title: 'Thuế (ước tính)',
      key: 'tax',
      render: (_, d) => `${taxRateOf(d.productId)}%`,
    },
  ];

  return (
    <div>
      <Title level={3}>Đơn giao hàng</Title>
      <TableToolbar
        searchValue={searchText}
        onSearchChange={setSearchText}
        searchPlaceholder="Tìm theo số đơn giao hoặc số đơn bán..."
        onAdd={hasPermission('delivery_order:create') ? openCreateModal : undefined}
        addTooltip="Tạo đơn giao hàng"
        onReload={() => {
          setSearchText('');
          setDebouncedSearch('');
          refreshAfterMutation({ resetToFirstPage: true, search: '' });
        }}
        filters={[{ name: 'status', label: 'Trạng thái', options: STATUS_FILTER_OPTIONS }]}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        betweenReloadExport={
          <Tooltip title="Người xác nhận giao hàng">
            <Button icon={<UserOutlined />} onClick={() => setConfirmedByModalOpen(true)} />
          </Tooltip>
        }
      />

      <Table
        rowKey="id"
        columns={columns}
        dataSource={deliveryOrders}
        loading={loading}
        pagination={{
          current: pagination.current,
          pageSize: pagination.pageSize,
          total: pagination.total,
          showSizeChanger: true,
          showTotal: (total) => `${total} đơn giao hàng`,
          onChange: (page, pageSize) => loadDeliveryOrders({ page, pageSize }),
        }}
      />

      <Modal
        title={
          editingOrder
            ? `${isReadOnly ? 'Xem' : 'Sửa'} đơn giao hàng ${editingOrder.docNumber}`
            : 'Tạo đơn giao hàng'
        }
        open={modalOpen}
        onOk={isReadOnly ? () => setModalOpen(false) : handleSubmit}
        onCancel={() => setModalOpen(false)}
        okText={isReadOnly ? 'Đóng' : 'Lưu'}
        cancelText="Hủy"
        cancelButtonProps={isReadOnly ? { style: { display: 'none' } } : undefined}
        width={1000}
        destroyOnHidden
      >
        {isReadOnly && (
          <Text type="warning" style={{ display: 'block', marginBottom: 12 }}>
            Đợt giao hàng này đã {editingOrder.status === 'CLOSED' ? 'xác nhận giao' : 'hủy'} - chỉ xem, không thể sửa.
          </Text>
        )}
        <Form form={form} layout="vertical" disabled={isReadOnly}>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Số đơn giao" name="docNumber" extra={editingOrder ? undefined : 'Để trống để tự sinh số'}>
                <Input disabled={!!editingOrder} placeholder="Tự sinh nếu để trống" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Ngày lập" name="docDate" rules={[{ required: true, message: 'Ngày lập không được để trống' }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Đơn hàng bán" name="salesOrderId" rules={[{ required: true, message: 'Chọn đơn hàng bán không được để trống' }]}>
                <Select
                  options={salesOrderOptions}
                  placeholder="Chọn đơn hàng đã duyệt"
                  disabled={!!editingOrder || !computationLoaded}
                  loading={!computationLoaded}
                  showSearch
                  optionFilterProp="label"
                  onChange={handleSalesOrderSelect}
                />
              </Form.Item>
            </Col>
            {/* Cac truong duoi day chi hien THAM KHAO, lay nguyen tu Don hang ban goc da chon o
                tren - khong dang ky name nen khong gui len server, giong het cac truong tren man
                Don hang ban (xem pages/sales/SalesOrder/index.jsx). */}
            <Col span={8}>
              <Form.Item label="Loại đơn" extra="Lấy từ Đơn hàng bán gốc">
                <Input disabled value={selectedSalesOrder ? orderTypeLabel(selectedSalesOrder.orderType) : ''} placeholder="Chọn Đơn hàng bán trước" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Ngày đặt hàng" extra="Lấy từ Đơn hàng bán gốc">
                <Input disabled value={selectedSalesOrder?.docDate || ''} placeholder="Chọn Đơn hàng bán trước" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Ngày giao hàng" extra="Lấy từ Đơn hàng bán gốc">
                <Input disabled value={selectedSalesOrder?.deliveryDate || ''} placeholder="Không có (đơn Van-Sales/Hàng mẫu)" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Khách hàng" extra="Lấy từ Đơn hàng bán gốc">
                <Input disabled value={selectedSalesOrder?.customer?.name || ''} placeholder="Chọn Đơn hàng bán trước" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                label="Kho xuất"
                name="warehouseId"
                rules={[{ required: true, message: 'Kho xuất không được để trống' }]}
                extra="Luôn lấy đúng kho của Đơn hàng bán gốc - không chọn kho khác được"
              >
                <Select options={warehouseOptions} placeholder="Chọn Đơn hàng bán trước" disabled />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Tuyến" extra="Lấy từ Đơn hàng bán gốc">
                <Input disabled value={selectedSalesOrder?.routeMaster?.name || ''} placeholder="Khách hàng chưa gán tuyến" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="NV bán hàng" extra="Lấy từ Đơn hàng bán gốc">
                <Input disabled value={selectedSalesOrder?.salesman?.fullName || ''} placeholder="Tuyến chưa có NVBH tại ngày đặt hàng" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Ghi chú" name="remarks">
                <Input />
              </Form.Item>
            </Col>
            {editingOrder && (
              <>
                <Col span={8}>
                  <Form.Item label="Trạng thái">
                    <div>{statusTag(editingOrder)}</div>
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="Người xác nhận">
                    <Input disabled value={editingOrder.confirmedBy?.fullName || editingOrder.confirmedBy?.username || '-'} />
                  </Form.Item>
                </Col>
              </>
            )}
          </Row>
        </Form>

        <Text strong>Số lượng giao (mặc định lấy theo số lượng CÒN LẠI chưa giao - sửa lại nếu đợt này giao ít hơn)</Text>
        <Table
          rowKey="id"
          size="small"
          columns={detailColumns}
          dataSource={detailRows}
          pagination={false}
          style={{ marginTop: 8 }}
          locale={{ emptyText: 'Chọn đơn hàng bán ở trên để hiện danh sách sản phẩm' }}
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
          * Số liệu thuế chỉ là ước tính hiển thị trước, không lưu gì xuống DB - chốt chính thức khi bấm "Xuất hóa đơn" sau khi đơn đã xác nhận.
        </Text>
      </Modal>

      <Modal
        title={invoicingOrder ? `Xuất hóa đơn - Đợt giao hàng ${invoicingOrder.docNumber}` : 'Xuất hóa đơn'}
        open={!!invoicingOrder}
        onOk={handleConfirmInvoice}
        onCancel={() => setInvoicingOrder(null)}
        okText="Xuất hóa đơn"
        cancelText="Hủy"
        width={700}
        destroyOnHidden
      >
        <Text type="secondary">
          Mặc định lấy toàn bộ số lượng còn lại chưa xuất hóa đơn của đợt giao này - sửa lại xuống nếu chỉ muốn xuất 1 phần (phần còn lại có thể xuất hóa đơn riêng sau).
        </Text>
        <Table
          rowKey="id"
          size="small"
          style={{ marginTop: 8 }}
          pagination={false}
          dataSource={invoiceRows}
          columns={[
            { title: 'Sản phẩm', key: 'product', render: (_, d) => optionLabel(productOptions, d.productId) },
            { title: 'ĐVT', dataIndex: 'uomName', key: 'uomName', render: (v, d) => v || fallbackUomName(d.productId) || '-' },
            { title: 'Còn lại chưa xuất HĐ', dataIndex: 'remainingQty', key: 'remainingQty', align: 'right' },
            {
              title: 'Số lượng xuất hóa đơn',
              key: 'quantity',
              render: (_, d) => (
                <InputNumber
                  min={0}
                  max={d.remainingQty}
                  value={d.quantity}
                  onChange={(v) => handleInvoiceRowQuantityChange(d.id, v)}
                  style={{ width: '100%' }}
                />
              ),
            },
          ]}
        />
      </Modal>

      <Modal
        title="Người xác nhận giao hàng"
        open={confirmedByModalOpen}
        onCancel={() => setConfirmedByModalOpen(false)}
        footer={<Button onClick={() => setConfirmedByModalOpen(false)}>Đóng</Button>}
        width={640}
        destroyOnHidden
      >
        <Table
          rowKey="id"
          size="small"
          dataSource={confirmedByOrders}
          loading={confirmedByLoading}
          pagination={{
            current: confirmedByPagination.current,
            pageSize: confirmedByPagination.pageSize,
            total: confirmedByPagination.total,
            onChange: (page, pageSize) => loadConfirmedByOrders(page, pageSize),
          }}
          columns={[
            { title: 'Số đơn giao', dataIndex: 'docNumber', key: 'docNumber' },
            { title: 'Đơn hàng bán', key: 'salesOrder', render: (_, r) => r.salesOrder?.docNumber },
            {
              title: 'Trạng thái',
              key: 'status',
              render: (_, r) => (r.status === 'CLOSED' ? <Tag color="green">Đã xác nhận</Tag> : <Tag color="gold">Chờ xác nhận</Tag>),
            },
            {
              title: 'Người xác nhận',
              key: 'confirmedBy',
              render: (_, r) => r.confirmedBy?.fullName || r.confirmedBy?.username || '-',
            },
          ]}
        />
      </Modal>
    </div>
  );
}
