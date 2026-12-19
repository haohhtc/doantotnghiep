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
  { value: 'CLOSED', label: 'Đã đóng' },
];

// Quyen chi tiet (goods_receipt:*) tu he thong phan quyen moi - xem PermissionCatalog o backend.

export default function GoodsReceiptPage() {
  const { selectedBranchId } = useBranch();
  const [receipts, setReceipts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [filterValues, setFilterValues] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReceipt, setEditingReceipt] = useState(null);
  const [detailRows, setDetailRows] = useState([]);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();
  const [detailForm] = Form.useForm();
  const uom = useWarehouseDocumentUom(detailForm, 'receipt');

  const supplierOptions = suppliers.map((s) => ({ value: s.id, label: `${s.code} - ${s.name}` }));
  // Loc theo Chi nhanh dang chon o Header - van giu rieng kho cua ban ghi dang sua (neu khac chi
  // nhanh dang chon) de Select khong mat label (giong bug da gap o Don giao hang).
  const warehouseOptions = warehouses
    .filter((w) => !selectedBranchId || w.branch?.id === selectedBranchId || w.id === editingReceipt?.warehouse?.id)
    .map((w) => ({ value: w.id, label: `${w.code} - ${w.name}` }));
  const productOptions = products.map((p) => ({ value: p.id, label: `${p.code} - ${p.name}` }));

  function optionLabel(options, id) {
    return options.find((o) => o.value === id)?.label || '';
  }

  function loadReference() {
    Promise.all([axiosClient.get('/suppliers'), axiosClient.get('/warehouses'), axiosClient.get('/products')])
      .then(([suppliersRes, warehousesRes, productsRes]) => {
        setSuppliers(suppliersRes.data.data);
        setWarehouses(warehousesRes.data.data);
        setProducts(productsRes.data.data);
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu tham chiếu'));
  }

  function loadReceipts(opts = {}) {
    setLoading(true);
    const page = opts.resetToFirstPage ? 1 : opts.page ?? pagination.current;
    const pageSize = opts.pageSize ?? pagination.pageSize;
    const search = opts.search !== undefined ? opts.search : debouncedSearch;
    const branchId = opts.branchId !== undefined ? opts.branchId : selectedBranchId;
    const status = 'status' in opts ? opts.status : filterValues.status;
    axiosClient
      .get('/goods-receipts/search', {
        params: {
          page: page - 1, size: pageSize, branchId: branchId || undefined, search: search || undefined,
          status: status || undefined,
        },
      })
      .then(({ data }) => {
        setReceipts(data.data.content);
        setPagination({ current: page, pageSize, total: data.data.totalElements });
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu phiếu nhập'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadReference();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchText.trim()), 400);
    return () => clearTimeout(t);
  }, [searchText]);

  useEffect(() => {
    loadReceipts({ resetToFirstPage: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBranchId, debouncedSearch, filterValues.status]);

  function openCreateModal() {
    setEditingReceipt(null);
    form.resetFields();
    form.setFieldsValue({ docDate: new Date().toLocaleDateString('sv-SE') });
    setDetailRows([]);
    setModalOpen(true);
  }

  function openEditModal(record) {
    setEditingReceipt(record);
    form.setFieldsValue({
      docNumber: record.docNumber,
      docDate: record.docDate,
      postingDate: record.postingDate,
      supplierId: record.supplier?.id,
      warehouseId: record.warehouse?.id,
      remarks: record.remarks,
    });
    setDetailRows(record.details.map((detail) => ({
      id: detail.id,
      detailId: detail.id,
      productId: detail.product.id,
      uomId: detail.uom?.id,
      uomName: (detail.uom || detail.product.uomGroup?.baseUom || detail.product.inventoryUom)?.name,
      quantity: detail.quantity,
    })));
    setModalOpen(true);
  }

  function handleDelete(record) {
    axiosClient
      .delete(`/goods-receipts/${record.id}`)
      .then(() => {
        message.success('Đã xóa phiếu nhập');
        loadReceipts();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xóa thất bại'));
  }

  function handleConfirmReceipt(record) {
    axiosClient
      .post(`/goods-receipts/${record.id}/confirm`)
      .then(() => {
        message.success('Đã xác nhận phiếu nhập - cộng vào tồn kho');
        loadReceipts();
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
        message.error('Phiếu nhập phải có ít nhất 1 dòng sản phẩm');
        return;
      }
      setSaving(true);
      const payload = {
        ...values,
        details: detailRows.map((detail) => ({
          id: detail.detailId, productId: detail.productId, uomId: detail.uomId, quantity: detail.quantity,
        })),
      };
      const request = editingReceipt
        ? axiosClient.put(`/goods-receipts/${editingReceipt.id}`, payload)
        : axiosClient.post('/goods-receipts', payload);
      request
        .then(() => {
          message.success(editingReceipt ? 'Cập nhật thành công' : 'Tạo phiếu nhập thành công');
          setModalOpen(false);
          loadReceipts(editingReceipt ? {} : { resetToFirstPage: true });
        })
        .catch((err) => message.error(err.response?.data?.message || 'Thao tác thất bại'))
        .finally(() => setSaving(false));
    }).catch(() => {});
  }

  const columns = [
    { title: 'Số phiếu', dataIndex: 'docNumber', key: 'docNumber' },
    { title: 'Ngày chứng từ', dataIndex: 'docDate', key: 'docDate' },
    { title: 'Ngày ghi sổ', dataIndex: 'postingDate', key: 'postingDate' },
    { title: 'Nhà cung cấp', key: 'supplier', render: (_, r) => r.supplier?.name },
    { title: 'Kho', key: 'warehouse', render: (_, r) => r.warehouse?.name },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (status) => (status === 'CLOSED' ? <Tag color="green">Đã đóng</Tag> : <Tag color="gold">Nháp</Tag>),
    },
    { title: 'Ghi chú', dataIndex: 'remarks', key: 'remarks' },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_, record) => (
        <Space>
          {hasPermission('goods_receipt:edit') && (
            <Button
              icon={<EditOutlined />}
              disabled={record.status === 'CLOSED'}
              onClick={() => openEditModal(record)}
            />
          )}
          {record.status === 'DRAFT' && hasPermission('goods_receipt:confirm') && (
            <Popconfirm
              title="Xác nhận phiếu nhập này?"
              description="Sau khi xác nhận sẽ cộng vào tồn kho và không thể sửa/xoá."
              onConfirm={() => handleConfirmReceipt(record)}
            >
              <Button icon={<CheckOutlined />} type="primary" ghost />
            </Popconfirm>
          )}
          {hasPermission('goods_receipt:delete') && (
            <Popconfirm
              title="Xóa phiếu nhập này?"
              disabled={record.status === 'CLOSED'}
              onConfirm={() => handleDelete(record)}
            >
              <Button icon={<DeleteOutlined />} danger disabled={record.status === 'CLOSED'} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const detailColumns = [
    { title: 'Sản phẩm', key: 'product', render: (_, d) => optionLabel(productOptions, d.productId) },
    { title: 'ĐVT', key: 'uom', render: (_, d) => d.uomName || '—' },
    { title: 'Số lượng', dataIndex: 'quantity', key: 'quantity' },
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
      <Title level={3}>Phiếu nhập kho</Title>
      <TableToolbar
        searchValue={searchText}
        onSearchChange={setSearchText}
        searchPlaceholder="Tìm theo số phiếu hoặc nhà cung cấp..."
        onAdd={hasPermission('goods_receipt:create') ? openCreateModal : undefined}
        addTooltip="Thêm phiếu nhập kho"
        onReload={() => {
          setSearchText('');
          setDebouncedSearch('');
          loadReceipts({ resetToFirstPage: true, search: '' });
        }}
        filters={[{ name: 'status', label: 'Trạng thái', options: STATUS_FILTER_OPTIONS }]}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
      />

      <Table
        rowKey="id"
        columns={columns}
        dataSource={receipts}
        loading={loading}
        pagination={{
          current: pagination.current,
          pageSize: pagination.pageSize,
          total: pagination.total,
          showSizeChanger: true,
          showTotal: (total) => `${total} phiếu nhập`,
          onChange: (page, pageSize) => loadReceipts({ page, pageSize }),
        }}
      />

      <Modal
        title={editingReceipt ? `Sửa phiếu nhập kho ${editingReceipt.docNumber}` : 'Thêm phiếu nhập kho'}
        open={modalOpen}
        onOk={handleSubmit}
        confirmLoading={saving}
        onCancel={() => setModalOpen(false)}
        okText="Lưu"
        cancelText="Hủy"
        width={800}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Số phiếu" name="docNumber" extra={editingReceipt ? undefined : 'Để trống để tự sinh số'}>
                <Input disabled={!!editingReceipt} placeholder="Tự sinh nếu để trống" />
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
              <Form.Item label="Nhà cung cấp" name="supplierId" rules={[{ required: true, message: 'Nhà cung cấp không được để trống' }]}>
                <Select options={supplierOptions} placeholder="Chọn nhà cung cấp" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Kho nhập" name="warehouseId" rules={[{ required: true, message: 'Kho nhập không được để trống' }]}>
                <Select options={warehouseOptions} placeholder="Chọn kho" />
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
          <Text strong>Chi tiết hàng nhập</Text>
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
        title="Thêm dòng hàng nhập"
        open={detailModalOpen}
        onOk={handleSubmitDetailRow}
        onCancel={closeDetailModal}
        okButtonProps={{ loading: uom.loading, disabled: !!uom.error }}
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
              <Form.Item label="Số lượng" name="quantity" rules={[{ required: true, message: 'Số lượng không được để trống' }]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          {uom.error && <Text type="danger" role="alert">{uom.error}</Text>}
        </Form>
      </Modal>
    </div>
  );
}
