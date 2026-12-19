import { useEffect, useState } from 'react';
import {
  Typography, Input, InputNumber, Button, Table, Tag, Space, Modal, Form, Select, Row, Col, Popconfirm, message,
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, CheckOutlined } from '@ant-design/icons';
import TableToolbar from '../../../components/TableToolbar';
import axiosClient from '../../../api/axiosClient';
import { hasPermission } from '../../../utils/auth';
import { useBranch } from '../../../contexts/BranchContext';
import useWarehouseDocumentUom from '../../../hooks/useWarehouseDocumentUom';

const { Title, Text } = Typography;
const { TextArea } = Input;

const STATUS_FILTER_OPTIONS = [
  { value: 'DRAFT', label: 'Nháp' },
  { value: 'CLOSED', label: 'Đã xuất' },
];

const REASON_OPTIONS = [
  { value: 'SALE', label: 'Xuất bán' },
  { value: 'DAMAGE', label: 'Xuất hủy / hàng hỏng' },
  { value: 'INTERNAL', label: 'Xuất dùng nội bộ' },
  { value: 'ADJUST', label: 'Điều chỉnh giảm sau kiểm kê' },
];

function reasonLabel(code) {
  return REASON_OPTIONS.find((o) => o.value === code)?.label || code;
}

// Quyen chi tiet (goods_issue:*) tu he thong phan quyen moi - xem PermissionCatalog o backend.

// Trang nay da noi API that (khong con mock) - xem backend/.../inventory/controller/GoodsIssueController.java.
// Man hinh doc lap thuc su (giong DMS that), KHONG gop vao Sales Order - xem tonghop.md muc Inventory.
export default function GoodsIssuePage() {
  const { selectedBranchId } = useBranch();
  const [issues, setIssues] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIssue, setEditingIssue] = useState(null);
  const [detailRows, setDetailRows] = useState([]);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [detailForm] = Form.useForm();
  const uom = useWarehouseDocumentUom(detailForm, 'issue');

  const warehouseOptions = warehouses
    .filter((w) => !selectedBranchId || w.branch?.id === selectedBranchId || w.id === editingIssue?.warehouse?.id)
    .map((w) => ({ value: w.id, label: `${w.code} - ${w.name}` }));
  const productOptions = products.map((p) => ({ value: p.id, label: `${p.code} - ${p.name}` }));

  function optionLabel(options, id) {
    return options.find((o) => o.value === id)?.label || '';
  }

  function loadData() {
    setLoading(true);
    Promise.all([
      axiosClient.get('/goods-issues'),
      axiosClient.get('/warehouses'),
      axiosClient.get('/products'),
    ])
      .then(([issuesRes, warehousesRes, productsRes]) => {
        setIssues(issuesRes.data.data);
        setWarehouses(warehousesRes.data.data);
        setProducts(productsRes.data.data);
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu phiếu xuất'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadData();
  }, []);

  const filteredIssues = issues.filter((i) => {
    if (selectedBranchId && i.warehouse?.branch?.id !== selectedBranchId) return false;
    if (filterValues.status && i.status !== filterValues.status) return false;
    const keyword = searchText.trim().toLowerCase();
    if (!keyword) return true;
    return i.docNumber.toLowerCase().includes(keyword) || (i.warehouse?.name || '').toLowerCase().includes(keyword);
  });

  function openCreateModal() {
    setEditingIssue(null);
    form.resetFields();
    form.setFieldsValue({ docDate: new Date().toISOString().slice(0, 10) });
    setDetailRows([]);
    setModalOpen(true);
  }

  function openEditModal(record) {
    setEditingIssue(record);
    form.setFieldsValue({
      docNumber: record.docNumber,
      docDate: record.docDate,
      postingDate: record.postingDate,
      warehouseId: record.warehouse?.id,
      reason: record.reason,
      remarks: record.remarks,
    });
    setDetailRows(record.items.map((item) => ({
      id: item.id,
      productId: item.product.id,
      uomId: item.uom?.id,
      uomName: (item.uom || item.product.uomGroup?.baseUom || item.product.inventoryUom)?.name,
      quantity: item.quantity,
      batch: item.batch,
      note: item.note,
    })));
    setModalOpen(true);
  }

  function handleDelete(record) {
    axiosClient
      .delete(`/goods-issues/${record.id}`)
      .then(() => {
        message.success('Đã xóa phiếu xuất kho');
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xóa thất bại'));
  }

  function handleConfirmIssue(record) {
    axiosClient
      .post(`/goods-issues/${record.id}/confirm`)
      .then(() => {
        message.success('Đã xác nhận phiếu xuất kho - trừ tồn kho');
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xác nhận thất bại'));
  }

  function handleAddDetailRow() {
    detailForm.resetFields();
    uom.reset();
    setDetailModalOpen(true);
  }

  function closeDetailModal() {
    uom.reset();
    setDetailModalOpen(false);
  }

  function handleSubmitDetailRow() {
    if (uom.loading || uom.error) return;
    detailForm.validateFields().then((values) => {
      const uomName = uom.options.find((option) => option.value === values.uomId)?.label;
      setDetailRows((prev) => [...prev, { id: Date.now(), ...values, uomName }]);
      closeDetailModal();
    }).catch(() => {});
  }

  function handleRemoveDetailRow(id) {
    setDetailRows((prev) => prev.filter((d) => d.id !== id));
  }

  function handleSubmit() {
    form.validateFields().then((values) => {
      if (detailRows.length === 0) {
        message.error('Phiếu xuất phải có ít nhất 1 dòng sản phẩm');
        return;
      }
      const payload = {
        ...values,
        items: detailRows.map((d) => ({ productId: d.productId, uomId: d.uomId, quantity: d.quantity, batch: d.batch, note: d.note })),
      };
      const request = editingIssue
        ? axiosClient.put(`/goods-issues/${editingIssue.id}`, payload)
        : axiosClient.post('/goods-issues', payload);
      request
        .then(() => {
          message.success(editingIssue ? 'Cập nhật thành công' : 'Tạo phiếu xuất kho thành công');
          setModalOpen(false);
          loadData();
        })
        .catch((err) => message.error(err.response?.data?.message || 'Thao tác thất bại'));
    });
  }

  const columns = [
    { title: 'Số phiếu', dataIndex: 'docNumber', key: 'docNumber' },
    { title: 'Ngày chứng từ', dataIndex: 'docDate', key: 'docDate' },
    { title: 'Ngày ghi sổ', dataIndex: 'postingDate', key: 'postingDate' },
    { title: 'Kho xuất', key: 'warehouse', render: (_, r) => r.warehouse?.name },
    { title: 'Lý do xuất', key: 'reason', render: (_, r) => reasonLabel(r.reason) },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (status) => (status === 'CLOSED' ? <Tag color="green">Đã xuất</Tag> : <Tag color="gold">Nháp</Tag>),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_, record) => (
        <Space>
          {hasPermission('goods_issue:edit') && (
            <Button icon={<EditOutlined />} disabled={record.status === 'CLOSED'} onClick={() => openEditModal(record)} />
          )}
          {record.status === 'DRAFT' && hasPermission('goods_issue:confirm') && (
            <Popconfirm
              title="Xác nhận phiếu xuất này?"
              description="Sau khi xác nhận sẽ trừ tồn kho và không thể sửa/xoá."
              onConfirm={() => handleConfirmIssue(record)}
            >
              <Button icon={<CheckOutlined />} type="primary" ghost />
            </Popconfirm>
          )}
          {hasPermission('goods_issue:delete') && (
            <Popconfirm title="Xóa phiếu này?" disabled={record.status === 'CLOSED'} onConfirm={() => handleDelete(record)}>
              <Button icon={<DeleteOutlined />} danger disabled={record.status === 'CLOSED'} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const detailColumns = [
    { title: 'Sản phẩm', key: 'product', render: (_, d) => optionLabel(productOptions, d.productId) },
    { title: 'ĐVT', key: 'uom', render: (_, item) => item.uomName || '—' },
    { title: 'Số lượng', dataIndex: 'quantity', key: 'quantity' },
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

  return (
    <div>
      <Title level={3}>Phiếu xuất kho</Title>
      <TableToolbar
        searchValue={searchText}
        onSearchChange={setSearchText}
        searchPlaceholder="Tìm theo số phiếu hoặc kho..."
        onAdd={hasPermission('goods_issue:create') ? openCreateModal : undefined}
        addTooltip="Thêm phiếu xuất kho"
        onReload={() => {
          loadData();
          setSearchText('');
        }}
        filters={[{ name: 'status', label: 'Trạng thái', options: STATUS_FILTER_OPTIONS }]}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
      />

      <Table rowKey="id" columns={columns} dataSource={filteredIssues} loading={loading} />

      <Modal
        title={editingIssue ? `Sửa phiếu xuất ${editingIssue.docNumber}` : 'Thêm phiếu xuất kho'}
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
              <Form.Item label="Số phiếu" name="docNumber" extra={editingIssue ? undefined : 'Để trống để tự sinh số'}>
                <Input disabled={!!editingIssue} placeholder="Tự sinh nếu để trống" />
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
              <Form.Item label="Kho xuất" name="warehouseId" rules={[{ required: true, message: 'Kho xuất không được để trống' }]}>
                <Select options={warehouseOptions} placeholder="Chọn kho" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Lý do xuất" name="reason" rules={[{ required: true, message: 'Lý do xuất không được để trống' }]}>
                <Select options={REASON_OPTIONS} placeholder="Chọn lý do" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Ghi chú" name="remarks">
                <TextArea rows={1} />
              </Form.Item>
            </Col>
          </Row>
        </Form>

        <div style={{ marginTop: 8, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text strong>Danh sách hàng xuất</Text>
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
      </Modal>

      <Modal
        title="Thêm dòng hàng xuất"
        open={detailModalOpen}
        onOk={handleSubmitDetailRow}
        onCancel={closeDetailModal}
        okButtonProps={{ loading: uom.loading, disabled: !!uom.error }}
        okText="Thêm"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form form={detailForm} layout="vertical">
          <Form.Item label="Sản phẩm" name="productId" rules={[{ required: true, message: 'Sản phẩm không được để trống' }]}>
            <Select
              options={productOptions}
              placeholder="Chọn sản phẩm"
              showSearch
              optionFilterProp="label"
              onChange={(productId) => uom.selectProduct(products.find((product) => product.id === productId))}
            />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="ĐVT" name="uomId" rules={[{ required: uom.options.length > 0, message: 'Chọn đơn vị tính' }]}>
                <Select options={uom.options} placeholder="Chọn ĐVT" loading={uom.loading} disabled={!uom.options.length} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Số lượng" name="quantity" rules={[
                { required: true, message: 'Số lượng không được để trống' },
                { type: 'number', min: 0.001, message: 'Số lượng xuất phải lớn hơn 0' },
              ]}>
                <InputNumber min={0.001} precision={3} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label="Ghi chú" name="note">
            <Input />
          </Form.Item>
          {uom.error && <Text type="danger" role="alert">{uom.error}</Text>}
        </Form>
      </Modal>
    </div>
  );
}
