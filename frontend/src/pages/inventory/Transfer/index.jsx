import { useEffect, useRef, useState } from 'react';
import {
  Typography, Input, InputNumber, Button, Table, Tag, Space, Modal, Form, Select, Row, Col, Popconfirm, message, Descriptions,
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, CheckOutlined, EyeOutlined } from '@ant-design/icons';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import TableToolbar from '../../../components/TableToolbar';
import axiosClient from '../../../api/axiosClient';
import { hasPermission } from '../../../utils/auth';
import { useBranch } from '../../../contexts/BranchContext';
import { getTenantCode } from '../../../state/tenantStore';
import { vanSaleDetailColumns } from '../vanSaleDetailColumns';

const WS_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api').replace(/\/api\/?$/, '') + '/ws';

const { Title, Text } = Typography;

const REASON_OPTIONS = [
  { value: 'REBALANCE', label: 'Cân đối tồn kho giữa các kho' },
  { value: 'REQUEST', label: 'Theo yêu cầu chi nhánh' },
  { value: 'CONSIGNMENT', label: 'Chuyển hàng ký gửi' },
  { value: 'DAMAGE', label: 'Hàng lỗi/hư hỏng' },
];

function reasonLabel(code) {
  return REASON_OPTIONS.find((o) => o.value === code)?.label || code;
}

const TYPE_LABEL = { TRANSFER: 'Điều chuyển kho', ADVANCE: 'Ứng hàng', RETURN: 'Trả hàng' };
const TYPE_FILTER_OPTIONS = [
  { value: 'TRANSFER', label: 'Điều chuyển kho' },
  { value: 'ADVANCE', label: 'Ứng hàng' },
  { value: 'RETURN', label: 'Trả hàng' },
];
const TYPE_COLOR = { TRANSFER: 'purple', ADVANCE: 'cyan', RETURN: 'orange' };

// Dieu chuyen kho, Ung hang, Tra hang dung CHUNG 1 bo ma trang thai (DRAFT/CLOSED/REJECTED) nhung
// CLOSED mang y nghia khac nhau ("Da nhan hang" vs "Da duyet") nen statusTag phai biet "Loai" cua dong.
function statusTag(record) {
  if (record.type === 'ADVANCE' || record.type === 'RETURN') {
    if (record.status === 'CLOSED') return <Tag color="green">Đã duyệt</Tag>;
    if (record.status === 'REJECTED') return <Tag color="red">Đã từ chối</Tag>;
    return <Tag color="gold">Chờ xác nhận</Tag>;
  }
  if (record.status === 'CLOSED') return <Tag color="green">Đã nhận hàng</Tag>;
  if (record.status === 'IN_TRANSIT') return <Tag color="blue">Đang vận chuyển</Tag>;
  if (record.status === 'REJECTED') return <Tag color="red">Đã từ chối</Tag>;
  return <Tag color="gold">Nháp</Tag>;
}

const STATUS_FILTER_OPTIONS = [
  { value: 'DRAFT', label: 'Nháp / Chờ xác nhận' },
  { value: 'IN_TRANSIT', label: 'Đang vận chuyển' },
  { value: 'CLOSED', label: 'Đã nhận hàng / Đã duyệt' },
  { value: 'REJECTED', label: 'Đã từ chối' },
];

// Buoc 1/2 cua Dieu chuyen kho (giong DMS that - man hinh rieng voi buoc Xac nhan di chuyen).
// Trang nay chi lam viec "kho nguon xac nhan xuat" (DRAFT -> IN_TRANSIT). Buoc "kho dich xac
// nhan nhan" (IN_TRANSIT -> CLOSED) nam o trang rieng /inventory/transfer-confirmation.
// Xem backend/.../inventory/controller/InventoryTransferController.java.
// Quyen chi tiet (inventory_transfer:*) tu he thong phan quyen moi - xem PermissionCatalog o backend.
export default function TransferPage() {
  const { selectedBranchId } = useBranch();
  const [transfers, setTransfers] = useState([]);
  const [advances, setAdvances] = useState([]);
  const [returns, setReturns] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTransfer, setEditingTransfer] = useState(null);
  const [detailRows, setDetailRows] = useState([]);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [viewRecord, setViewRecord] = useState(null);
  const [form] = Form.useForm();
  const [detailForm] = Form.useForm();

  // Ca "Kho di" lan "Kho den" deu loc theo DUNG Chi nhanh dang chon o Header (theo yeu cau nguoi
  // dung - chi dieu chuyen GIUA cac kho trong CUNG 1 chi nhanh, vd Kho chinh <-> Kho Van, khong
  // cho lien chi nhanh nua) - giu them kho dang duoc chon san khi sua (editingTransfer) de khong
  // bi mat option neu sau do doi Chi nhanh khac, giong cach GoodsIssue/index.jsx da lam.
  const fromWarehouseOptions = warehouses
    .filter((w) => !selectedBranchId || w.branch?.id === selectedBranchId || w.id === editingTransfer?.fromWarehouse?.id)
    .map((w) => ({ value: w.id, label: `${w.code} - ${w.name}` }));
  const toWarehouseOptions = warehouses
    .filter((w) => !selectedBranchId || w.branch?.id === selectedBranchId || w.id === editingTransfer?.toWarehouse?.id)
    .map((w) => ({ value: w.id, label: `${w.code} - ${w.name}` }));
  const productOptions = products.map((p) => ({ value: p.id, label: `${p.code} - ${p.name}` }));
  const employeeOptions = employees.map((u) => ({ value: u.id, label: u.fullName || u.username }));

  function optionLabel(options, id) {
    return options.find((o) => o.value === id)?.label || '';
  }

  function loadData() {
    setLoading(true);
    // GET /api/users chi ADMIN + WAREHOUSE_MANAGER duoc doc (xem SecurityConfig) - chi goi khi
    // can, tranh 403 lam fail ca Promise.all doi voi SALES_STAFF (chi xem).
    const requests = [
      axiosClient.get('/inventory-transfers'),
      // skipCache: ket qua Ung/Tra hang (Xac nhan/Tu choi) co the vua xay ra o trang "Xac nhan di
      // chuyen" (tab/thiet bi khac) - luon lay du lieu moi nhat, khong dung cache GET 2 phut.
      axiosClient.get('/van-sale-advances', { skipCache: true }),
      axiosClient.get('/van-sale-returns', { skipCache: true }),
      axiosClient.get('/warehouses'),
      axiosClient.get('/products'),
    ];
    if (hasPermission('inventory_transfer:create') || hasPermission('inventory_transfer:edit')) requests.push(axiosClient.get('/users'));

    Promise.all(requests)
      .then(([transfersRes, advancesRes, returnsRes, warehousesRes, productsRes, usersRes]) => {
        setTransfers(transfersRes.data.data);
        // Chi hien Ung hang/Tra hang da XU LY XONG (Da duyet/Da tu choi) - dong con "Cho xac nhan"
        // (DRAFT) van chi nam o trang "Xac nhan di chuyen hang ton kho" (hang doi cho xu ly),
        // tranh hien trung 1 phieu o ca 2 trang cung luc. Thu tu hien thi (moi nhat len dau) xu ly
        // rieng khi gop cac mang thanh "combined" ben duoi, khong sap o day nua.
        setAdvances(advancesRes.data.data.filter((a) => a.status === 'CLOSED' || a.status === 'REJECTED'));
        setReturns(returnsRes.data.data.filter((r) => r.status === 'CLOSED' || r.status === 'REJECTED'));
        setWarehouses(warehousesRes.data.data);
        setProducts(productsRes.data.data);
        if (usersRes) setEmployees(usersRes.data.data);
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu điều chuyển kho'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadData();
  }, []);

  // Realtime: Ung hang vua duoc Xac nhan/Tu choi o trang "Xac nhan di chuyen" (tab/thiet bi khac)
  // se phat eventType ADVANCE_CONFIRMED/ADVANCE_REJECTED qua /topic/inventory - nghe va tu tai lai
  // de phieu do hien ngay len day, khong can F5.
  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;
  const selectedBranchIdRef = useRef(selectedBranchId);
  selectedBranchIdRef.current = selectedBranchId;
  useEffect(() => {
    const client = new Client({
      webSocketFactory: () => new SockJS(WS_URL),
      reconnectDelay: 5000,
      onConnect: () => {
        const REFRESH_EVENTS = ['ADVANCE_CONFIRMED', 'ADVANCE_REJECTED', 'RETURN_CONFIRMED', 'RETURN_REJECTED'];
        client.subscribe('/topic/inventory', (msg) => {
          const { eventType, branchId, tenant } = JSON.parse(msg.body);
          if (tenant && tenant !== getTenantCode()) return;
          if (!REFRESH_EVENTS.includes(eventType)) return;
          if (branchId != null && selectedBranchIdRef.current != null && Number(branchId) !== selectedBranchIdRef.current) return;
          loadDataRef.current();
        });
      },
    });
    client.activate();
    return () => client.deactivate();
  }, []);

  // Gop roi sap lai theo DUNG thoi gian tao thuc te (createdAt) - KHONG duoc de nguyen 2 khoi
  // rieng (het Dieu chuyen kho roi moi toi Ung hang) vi nhu vay 1 phieu Ung hang moi tao van bi
  // "ket" o cuoi danh sach, duoi het moi phieu Dieu chuyen kho cu hon - id rieng tung bang khong
  // so sanh duoc thoi gian thuc giua 2 loai khac nhau.
  function warehouseLabel(record, direction) {
    if (record.type === 'TRANSFER') {
      return (direction === 'from' ? record.fromWarehouse?.name : record.toWarehouse?.name) || '-';
    }
    if (record.status === 'CLOSED') {
      return (direction === 'from' ? record.fromWarehouseName : record.toWarehouseName) || '-';
    }

    const branchId = record.employee?.user?.branch?.id;
    if (branchId == null) return '-';
    const mainSide = record.type === 'ADVANCE' ? 'from' : 'to';
    const warehouseType = direction === mainSide ? 'MAIN' : 'VAN';
    const warehouse = warehouses.find((w) => w.branch?.id === branchId && w.warehouseType === warehouseType);
    return warehouse ? `${warehouse.name} (dự kiến)` : '-';
  }

  const combined = [
    ...transfers.map((t) => ({ ...t, type: 'TRANSFER', key: `T-${t.id}` })),
    ...advances.map((a) => ({ ...a, type: 'ADVANCE', key: `A-${a.id}` })),
    ...returns.map((r) => ({ ...r, type: 'RETURN', key: `R-${r.id}` })),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // Dieu chuyen kho loc theo Kho DI thuoc Chi nhanh dang chon o Header (buoc "kho nguon xac nhan
  // xuat" dien ra o chinh trang nay). Ung hang/Tra hang loc theo chi nhanh cua NVBH (backend tu
  // "patch" employee.user.branch - xem VanSaleAdvanceService/VanSaleReturnService.enrichResolvedBranch()).
  const filteredData = combined.filter((r) => {
    if (r.type === 'TRANSFER' && selectedBranchId && r.fromWarehouse?.branch?.id !== selectedBranchId) return false;
    if (r.type !== 'TRANSFER' && selectedBranchId && r.employee?.user?.branch?.id !== selectedBranchId) return false;
    if (filterValues.type && r.type !== filterValues.type) return false;
    if (filterValues.status && r.status !== filterValues.status) return false;
    const keyword = searchText.trim().toLowerCase();
    if (!keyword) return true;
    return r.docNumber.toLowerCase().includes(keyword);
  });

  function openCreateModal() {
    setEditingTransfer(null);
    form.resetFields();
    form.setFieldsValue({ docDate: new Date().toISOString().slice(0, 10) });
    setDetailRows([]);
    setModalOpen(true);
  }

  function openEditModal(record) {
    setEditingTransfer(record);
    form.setFieldsValue({
      docNumber: record.docNumber,
      docDate: record.docDate,
      postingDate: record.postingDate,
      fromWarehouseId: record.fromWarehouse?.id,
      toWarehouseId: record.toWarehouse?.id,
      salesEmployeeId: record.salesEmployee?.id,
      reason: record.reason,
      remarks: record.remarks,
    });
    setDetailRows(record.items.map((d) => ({ id: d.id, productId: d.product.id, quantity: d.quantity, batch: d.batch, note: d.note })));
    setModalOpen(true);
  }

  function handleDelete(record) {
    axiosClient
      .delete(`/inventory-transfers/${record.id}`)
      .then(() => {
        message.success('Đã xóa phiếu điều chuyển');
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xóa thất bại'));
  }

  function handleConfirmSend(record) {
    axiosClient
      .post(`/inventory-transfers/${record.id}/confirm-send`)
      .then(() => {
        message.success('Đã xác nhận xuất kho nguồn - hàng đang vận chuyển');
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xác nhận thất bại'));
  }

  function handleAddDetailRow() {
    detailForm.resetFields();
    setDetailModalOpen(true);
  }

  function handleSubmitDetailRow() {
    detailForm.validateFields().then((values) => {
      setDetailRows((prev) => [...prev, { id: Date.now(), ...values }]);
      setDetailModalOpen(false);
    });
  }

  function handleRemoveDetailRow(id) {
    setDetailRows((prev) => prev.filter((d) => d.id !== id));
  }

  function handleSubmit() {
    form.validateFields().then((values) => {
      if (values.fromWarehouseId === values.toWarehouseId) {
        message.error('Kho đi và kho đến không được trùng nhau');
        return;
      }
      if (detailRows.length === 0) {
        message.error('Phiếu điều chuyển phải có ít nhất 1 dòng sản phẩm');
        return;
      }
      const payload = {
        ...values,
        items: detailRows.map((d) => ({ productId: d.productId, quantity: d.quantity, batch: d.batch, note: d.note })),
      };
      const request = editingTransfer
        ? axiosClient.put(`/inventory-transfers/${editingTransfer.id}`, payload)
        : axiosClient.post('/inventory-transfers', payload);
      request
        .then(() => {
          message.success(editingTransfer ? 'Cập nhật thành công' : 'Tạo phiếu điều chuyển thành công');
          setModalOpen(false);
          loadData();
        })
        .catch((err) => message.error(err.response?.data?.message || 'Thao tác thất bại'));
    });
  }

  const totalQty = detailRows.reduce((sum, d) => sum + Number(d.quantity || 0), 0);

  const columns = [
    {
      title: 'Loại',
      key: 'type',
      render: (_, r) => <Tag color={TYPE_COLOR[r.type]}>{TYPE_LABEL[r.type]}</Tag>,
    },
    { title: 'Số phiếu', dataIndex: 'docNumber', key: 'docNumber' },
    { title: 'Ngày chứng từ', key: 'docDate', render: (_, r) => (r.type === 'TRANSFER' ? r.docDate : (r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN') : '-')) },
    { title: 'Kho đi', key: 'from', render: (_, r) => warehouseLabel(r, 'from') },
    { title: 'Kho đến', key: 'to', render: (_, r) => warehouseLabel(r, 'to') },
    {
      title: 'Nhân viên phụ trách',
      key: 'employee',
      render: (_, r) =>
        r.type === 'TRANSFER'
          ? (r.salesEmployee?.fullName || r.salesEmployee?.username || '-')
          : (r.employee?.fullName || '-'),
    },
    { title: 'Trạng thái', key: 'status', render: (_, r) => statusTag(r) },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_, record) => {
        const isTransfer = record.type === 'TRANSFER';
        const isDraft = isTransfer && record.status === 'DRAFT';
        return (
          <Space>
            <Button icon={<EyeOutlined />} onClick={() => setViewRecord(record)}>
              Xem
            </Button>
            {isTransfer && hasPermission('inventory_transfer:edit') && (
              <Button icon={<EditOutlined />} disabled={!isDraft} onClick={() => openEditModal(record)} />
            )}
            {isTransfer && isDraft && hasPermission('inventory_transfer:confirm_send') && (
              <Popconfirm
                title="Xác nhận xuất kho nguồn?"
                description="Sau khi xác nhận sẽ trừ tồn kho nguồn, hàng chuyển sang trạng thái đang vận chuyển."
                onConfirm={() => handleConfirmSend(record)}
              >
                <Button icon={<CheckOutlined />} type="primary" ghost />
              </Popconfirm>
            )}
            {isTransfer && hasPermission('inventory_transfer:delete') && (
              <Popconfirm title="Xóa phiếu này?" disabled={!isDraft} onConfirm={() => handleDelete(record)}>
                <Button icon={<DeleteOutlined />} danger disabled={!isDraft} />
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  const detailColumns = [
    { title: 'Sản phẩm', key: 'product', render: (_, d) => optionLabel(productOptions, d.productId) },
    { title: 'Số lượng', dataIndex: 'quantity', key: 'quantity' },
    { title: 'Số lô', dataIndex: 'batch', key: 'batch' },
    { title: 'Ghi chú', dataIndex: 'note', key: 'note' },
    {
      title: '',
      key: 'actions',
      width: 60,
      render: (_, record) => (
        <Button size="small" icon={<DeleteOutlined />} danger onClick={() => handleRemoveDetailRow(record.id)} />
      ),
    },
  ];

  const viewDetailColumns = [
    { title: 'Sản phẩm', key: 'product', render: (_, d) => d.product?.name },
    { title: 'Số lượng', dataIndex: 'quantity', key: 'quantity' },
    { title: 'Số lô', dataIndex: 'batch', key: 'batch' },
    { title: 'Ghi chú', dataIndex: 'note', key: 'note' },
  ];

  return (
    <div>
      <Title level={3}>Chuyển hàng tồn kho</Title>
      <TableToolbar
        searchValue={searchText}
        onSearchChange={setSearchText}
        searchPlaceholder="Tìm theo số phiếu..."
        onAdd={hasPermission('inventory_transfer:create') ? openCreateModal : undefined}
        addTooltip="Thêm phiếu điều chuyển"
        onReload={() => {
          loadData();
          setSearchText('');
        }}
        filters={[
          { name: 'type', label: 'Loại', options: TYPE_FILTER_OPTIONS },
          { name: 'status', label: 'Trạng thái', options: STATUS_FILTER_OPTIONS },
        ]}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
      />

      <Table rowKey="key" columns={columns} dataSource={filteredData} loading={loading} />

      <Modal
        title={editingTransfer ? `Sửa phiếu điều chuyển ${editingTransfer.docNumber}` : 'Thêm phiếu điều chuyển'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => setModalOpen(false)}
        okText="Lưu"
        cancelText="Hủy"
        width={800}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Số phiếu" name="docNumber" extra={editingTransfer ? undefined : 'Để trống để tự sinh số'}>
                <Input disabled={!!editingTransfer} placeholder="Tự sinh nếu để trống" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Ngày chứng từ" name="docDate" rules={[{ required: true, message: 'Ngày chứng từ không được để trống' }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Ngày ghi sổ" name="postingDate">
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Kho đi" name="fromWarehouseId" rules={[{ required: true, message: 'Kho đi không được để trống' }]}>
                <Select options={fromWarehouseOptions} placeholder="Chọn kho đi" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Kho đến" name="toWarehouseId" rules={[{ required: true, message: 'Kho đến không được để trống' }]}>
                <Select options={toWarehouseOptions} placeholder="Chọn kho đến" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Nhân viên phụ trách" name="salesEmployeeId">
                <Select options={employeeOptions} placeholder="Chọn nhân viên" allowClear />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Lý do" name="reason" rules={[{ required: true, message: 'Lý do không được để trống' }]}>
                <Select options={REASON_OPTIONS} placeholder="Chọn lý do" />
              </Form.Item>
            </Col>
          </Row>
        </Form>

        <div style={{ marginTop: 8, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text strong>Danh sách hàng điều chuyển</Text>
          <Button size="small" icon={<PlusOutlined />} onClick={handleAddDetailRow}>
            Thêm dòng
          </Button>
        </div>
        <Table
          rowKey="id"
          size="small"
          columns={detailColumns}
          dataSource={detailRows}
          pagination={false}
          locale={{ emptyText: 'Không có dữ liệu' }}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
          <Text>
            Tổng số lượng: <Text strong>{totalQty.toLocaleString('vi-VN')}</Text>
          </Text>
        </div>
      </Modal>

      <Modal
        title="Thêm dòng hàng điều chuyển"
        open={detailModalOpen}
        onOk={handleSubmitDetailRow}
        onCancel={() => setDetailModalOpen(false)}
        okText="Thêm"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form form={detailForm} layout="vertical">
          <Form.Item label="Sản phẩm" name="productId" rules={[{ required: true, message: 'Sản phẩm không được để trống' }]}>
            <Select options={productOptions} placeholder="Chọn sản phẩm" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Số lượng" name="quantity" rules={[{ required: true, message: 'Số lượng không được để trống' }]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Số lô" name="batch">
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label="Ghi chú" name="note">
            <Input />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={viewRecord ? `Chi tiết phiếu ${viewRecord.docNumber}` : ''}
        open={!!viewRecord}
        onCancel={() => setViewRecord(null)}
        footer={null}
        width={700}
      >
        {viewRecord && viewRecord.type === 'TRANSFER' && (
          <>
            <Descriptions column={2} bordered size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label="Số phiếu">{viewRecord.docNumber}</Descriptions.Item>
              <Descriptions.Item label="Trạng thái">{statusTag(viewRecord)}</Descriptions.Item>
              <Descriptions.Item label="Kho đi">{viewRecord.fromWarehouse?.name || '-'}</Descriptions.Item>
              <Descriptions.Item label="Kho đến">{viewRecord.toWarehouse?.name || '-'}</Descriptions.Item>
              <Descriptions.Item label="Nhân viên phụ trách">
                {viewRecord.salesEmployee?.fullName || viewRecord.salesEmployee?.username || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Ngày chứng từ">{viewRecord.docDate || '-'}</Descriptions.Item>
              <Descriptions.Item label="Lý do" span={2}>{reasonLabel(viewRecord.reason) || '-'}</Descriptions.Item>
              <Descriptions.Item label="Ghi chú" span={2}>{viewRecord.remarks || '-'}</Descriptions.Item>
            </Descriptions>
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={viewRecord.items}
              columns={viewDetailColumns}
              summary={(items) => (
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0}>
                    <strong>Tổng số lượng</strong>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={1}>
                    <strong>{items.reduce((sum, d) => sum + Number(d.quantity || 0), 0).toLocaleString('vi-VN')}</strong>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={2} />
                  <Table.Summary.Cell index={3} />
                </Table.Summary.Row>
              )}
            />
          </>
        )}
        {viewRecord && (viewRecord.type === 'ADVANCE' || viewRecord.type === 'RETURN') && (
          <>
            <Descriptions column={2} bordered size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label="Số phiếu">{viewRecord.docNumber}</Descriptions.Item>
              <Descriptions.Item label="Trạng thái">{statusTag(viewRecord)}</Descriptions.Item>
              <Descriptions.Item label="Kho đi">{warehouseLabel(viewRecord, 'from')}</Descriptions.Item>
              <Descriptions.Item label="Kho đến">{warehouseLabel(viewRecord, 'to')}</Descriptions.Item>
              <Descriptions.Item label="Nhân viên">{viewRecord.employee?.fullName}</Descriptions.Item>
              <Descriptions.Item label="Chi nhánh">{viewRecord.employee?.user?.branch?.name || '-'}</Descriptions.Item>
              <Descriptions.Item label="Ngày giờ tạo">
                {viewRecord.createdAt ? new Date(viewRecord.createdAt).toLocaleString('vi-VN') : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Ngày chứng từ">{viewRecord.docDate || '-'}</Descriptions.Item>
              <Descriptions.Item label="Lý do" span={2}>{viewRecord.reason || '-'}</Descriptions.Item>
              <Descriptions.Item label="Ghi chú" span={2}>{viewRecord.remarks || '-'}</Descriptions.Item>
            </Descriptions>
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={viewRecord.items}
              columns={vanSaleDetailColumns}
              summary={(items) => (
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0}>
                    <strong>Tổng số lượng</strong>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={1}>
                    <strong>{items.reduce((sum, d) => sum + Number(d.quantity || 0), 0).toLocaleString('vi-VN')}</strong>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={2} />
                </Table.Summary.Row>
              )}
            />
          </>
        )}
      </Modal>
    </div>
  );
}
