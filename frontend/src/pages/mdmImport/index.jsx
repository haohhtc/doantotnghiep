import { useEffect, useState } from 'react';
import { Typography, Card, Select, Button, Upload, Alert, Table, Space, Statistic, Row, Col, Tag, message, Steps } from 'antd';
import { DownloadOutlined, InboxOutlined, CheckCircleOutlined, CloudUploadOutlined } from '@ant-design/icons';
import axiosClient from '../../api/axiosClient';
import { hasPermission } from '../../utils/auth';

const { Title, Paragraph, Text } = Typography;

// Quyen "tao" cua tung danh muc - khop SecurityConfig (/api/mdm-import/<loai>/**).
const CREATE_PERMISSION = {
  'regions': 'region:create',
  'provinces': 'province:create',
  'districts': 'district:create',
  'wards': 'ward:create',
  'uoms': 'uom:create',
  'uom-groups': 'uom_group:create',
  'uom-conversions': 'uom_group:create',
  'tax-groups': 'tax_group:create',
  'product-categories': 'product_category:create',
  'product-groups': 'product_group:create',
  'product-group-members': 'product_group:create',
  'products': 'product:create',
  'price-lists': 'price_list:create',
  'price-list-items': 'price_list:create',
  'employee-positions': 'employee_position:create',
  'salesman-types': 'salesman_type:create',
  'employees': 'employee:create',
  'branches': 'branch:create',
  'warehouses': 'warehouse:create',
  'selling-zones': 'selling_zone:create',
  'suppliers': 'supplier:create',
  'customer-channels': 'customer_channel:create',
  'customer-groups': 'customer_group:create',
  'customer-group-members': 'customer_group:create',
  'customers': 'customer:create',
  'route-masters': 'route_master:create',
  'route-outlets': 'route_master:create',
  'route-salesmen': 'route_master:create',
  'route-managers': 'route_master:create',
};

const STATUS_TAG = {
  SUCCESS: <Tag color="green">Đã nhập</Tag>,
  REJECTED: <Tag color="orange">Bị từ chối (có lỗi)</Tag>,
  FAILED: <Tag color="red">Thất bại</Tag>,
};

// Nhap du lieu nen (MDM) tu Excel: tai tep mau -> dien du lieu -> "Kiem tra" (khong ghi gi) ->
// "Nhap du lieu" (tat ca hoac khong: chi ghi khi toan bo tep khong co loi). Xem backend/.../mdmimport/.
export default function MdmImportPage() {
  const [types, setTypes] = useState([]);
  const [typeKey, setTypeKey] = useState(null);
  const [fileList, setFileList] = useState([]);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState([]);

  const allowedTypes = types.filter((t) => hasPermission(CREATE_PERMISSION[t.key]));
  const current = allowedTypes.find((t) => t.key === typeKey);
  const file = fileList[0]?.originFileObj || fileList[0];

  function loadHistory() {
    axiosClient
      .get('/mdm-import/history', { skipCache: true })
      .then(({ data }) => setHistory(data.data))
      .catch(() => {});
  }

  useEffect(() => {
    axiosClient
      .get('/mdm-import/types')
      .then(({ data }) => {
        setTypes(data.data);
        const first = data.data.find((t) => hasPermission(CREATE_PERMISSION[t.key]));
        if (first) setTypeKey(first.key);
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được danh sách loại dữ liệu'));
    loadHistory();
  }, []);

  function reset() {
    setFileList([]);
    setResult(null);
  }

  function downloadTemplate() {
    axiosClient
      .get(`/mdm-import/${typeKey}/template`, { responseType: 'blob', skipCache: true })
      .then(({ data }) => {
        const url = URL.createObjectURL(data);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mau-nhap-${typeKey}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      })
      .catch(() => message.error('Không tải được tệp mẫu'));
  }

  function send(action) {
    if (!file) {
      message.warning('Hãy chọn tệp Excel trước');
      return;
    }
    const form = new FormData();
    form.append('file', file);
    setBusy(true);
    axiosClient
      .post(`/mdm-import/${typeKey}/${action}`, form)
      .then(({ data }) => {
        setResult(data.data);
        if (action === 'commit') {
          if (data.data.committed) {
            message.success(data.data.message);
            setFileList([]);
          } else {
            message.error(data.data.message);
          }
          loadHistory();
        }
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không xử lý được tệp'))
      .finally(() => setBusy(false));
  }

  const step = result?.committed ? 3 : result ? 2 : file ? 1 : 0;
  const canCommit = result && !result.committed && result.errorCount === 0 && file;

  const errorColumns = [
    { title: 'Dòng Excel', dataIndex: 'row', width: 110 },
    { title: 'Cột', dataIndex: 'column', width: 200 },
    { title: 'Lỗi', dataIndex: 'message' },
  ];

  const historyColumns = [
    { title: 'Thời gian', dataIndex: 'createdAt', width: 170, render: (v) => (v ? v.replace('T', ' ').slice(0, 19) : '') },
    { title: 'Loại', dataIndex: 'importType', width: 120, render: (v) => types.find((t) => t.key === v)?.label || v },
    { title: 'Tệp', dataIndex: 'fileName' },
    { title: 'Tổng dòng', dataIndex: 'totalRows', width: 100 },
    { title: 'Đã nhập', dataIndex: 'successRows', width: 90 },
    { title: 'Lỗi', dataIndex: 'errorCount', width: 70 },
    { title: 'Kết quả', dataIndex: 'status', width: 170, render: (v) => STATUS_TAG[v] || v },
    { title: 'Người nhập', dataIndex: 'createdBy', width: 140 },
  ];

  if (types.length > 0 && allowedTypes.length === 0) {
    return (
      <div>
        <Title level={3}>Nhập dữ liệu từ Excel</Title>
        <Alert type="warning" showIcon message="Tài khoản chưa có quyền tạo sản phẩm, khách hàng hoặc nhà cung cấp nên không dùng được chức năng này." />
      </div>
    );
  }

  return (
    <div>
      <Title level={3}>Nhập dữ liệu nền từ Excel</Title>
      <Paragraph type="secondary">
        Dùng khi dựng môi trường cho công ty mới hoặc nạp danh mục số lượng lớn. Hệ thống kiểm tra toàn bộ tệp trước.
        Chỉ khi không có dòng nào lỗi thì dữ liệu mới được ghi, nếu có lỗi sẽ không ghi dòng nào.
        Nên nhập theo thứ tự: nhà cung cấp, sản phẩm, khách hàng. Chi nhánh, đơn vị tính và nhóm sản phẩm cần có sẵn.
      </Paragraph>

      <Steps
        current={step}
        style={{ marginBottom: 20 }}
        items={[{ title: 'Tải tệp mẫu' }, { title: 'Chọn tệp đã điền' }, { title: 'Kiểm tra' }, { title: 'Nhập dữ liệu' }]}
      />

      <Card title="1. Chọn loại dữ liệu" style={{ marginBottom: 16 }}>
        <Select
          showSearch
          style={{ width: 460, maxWidth: '100%' }}
          value={typeKey}
          optionFilterProp="label"
          placeholder="Chọn danh mục cần nhập"
          options={allowedTypes.map((t, i) => ({ value: t.key, label: `${i + 1}. ${t.label}` }))}
          onChange={(value) => {
            setTypeKey(value);
            reset();
          }}
        />
        {current && (
          <div style={{ marginTop: 12 }}>
            <Text type="secondary">{current.description}</Text>
            {(current.sheets || [{ name: 'Dữ liệu', columns: current.columns }]).map((sh, idx, arr) => (
              <div key={sh.name} style={{ marginTop: 8 }}>
                {arr.length > 1 && <Text strong>Sheet {idx + 1}: {sh.name}. </Text>}
                {sh.columns.map((c) => (
                  <Tag key={c.key} color={c.required ? 'gold' : 'default'}>
                    {c.label}
                    {c.required ? ' *' : ''}
                  </Tag>
                ))}
              </div>
            ))}
            <Button style={{ marginTop: 12 }} icon={<DownloadOutlined />} onClick={downloadTemplate}>
              Tải tệp mẫu (.xlsx)
            </Button>
          </div>
        )}
      </Card>

      <Card title="2. Chọn tệp và kiểm tra" style={{ marginBottom: 16 }}>
        <Upload.Dragger
          accept=".xlsx"
          maxCount={1}
          fileList={fileList}
          beforeUpload={() => false}
          onChange={({ fileList: fl }) => {
            setFileList(fl.slice(-1));
            setResult(null);
          }}
          onRemove={reset}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">Kéo thả tệp Excel vào đây hoặc bấm để chọn</p>
          <p className="ant-upload-hint">Chỉ nhận .xlsx, tối đa 5000 dòng và 5 MB mỗi tệp</p>
        </Upload.Dragger>

        <Space style={{ marginTop: 16 }}>
          <Button type="primary" disabled={!file || !typeKey} loading={busy} onClick={() => send('validate')}>
            Kiểm tra tệp
          </Button>
          <Button
            type="primary"
            icon={<CloudUploadOutlined />}
            disabled={!canCommit}
            loading={busy}
            onClick={() => send('commit')}
          >
            Nhập dữ liệu
          </Button>
        </Space>

        {result && (
          <div style={{ marginTop: 20 }}>
            {result.committed ? (
              <Alert type="success" showIcon icon={<CheckCircleOutlined />} message={result.message} />
            ) : result.errorCount > 0 ? (
              <Alert type="error" showIcon message={result.message} />
            ) : (
              <Alert type="success" showIcon message={result.message} />
            )}
            <Row gutter={16} style={{ margin: '16px 0' }}>
              <Col span={6}><Statistic title="Tổng số dòng" value={result.totalRows} /></Col>
              <Col span={6}><Statistic title="Dòng hợp lệ" value={result.validRows} valueStyle={{ color: '#3f8600' }} /></Col>
              <Col span={6}><Statistic title="Số lỗi" value={result.errorCount} valueStyle={{ color: result.errorCount ? '#cf1322' : undefined }} /></Col>
              <Col span={6}><Statistic title="Đã ghi" value={result.inserted} /></Col>
            </Row>
            {result.errors.length > 0 && (
              <>
                <Text type="secondary">
                  Sửa các dòng dưới đây trong tệp Excel rồi chọn lại tệp
                  {result.errorCount > result.errors.length ? ` (hiển thị ${result.errors.length}/${result.errorCount} lỗi đầu tiên)` : ''}.
                </Text>
                <Table
                  size="small"
                  style={{ marginTop: 8 }}
                  rowKey={(r, i) => `${r.row}-${r.column}-${i}`}
                  columns={errorColumns}
                  dataSource={result.errors}
                  pagination={{ pageSize: 10, showSizeChanger: false }}
                />
              </>
            )}
          </div>
        )}
      </Card>

      <Card title="Lịch sử nhập gần đây">
        <Table
          size="small"
          rowKey="id"
          columns={historyColumns}
          dataSource={history}
          pagination={{ pageSize: 8, showSizeChanger: false }}
        />
      </Card>
    </div>
  );
}
