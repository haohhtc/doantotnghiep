import { useEffect, useRef, useState } from 'react';
import { Typography, Button, Table, Tag, Space, Popconfirm, message, Modal, Descriptions } from 'antd';
import { CheckOutlined, CloseOutlined, EyeOutlined } from '@ant-design/icons';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import TableToolbar from '../../../components/TableToolbar';
import axiosClient from '../../../api/axiosClient';
import { hasPermission } from '../../../utils/auth';
import { useBranch } from '../../../contexts/BranchContext';
import { getTenantCode } from '../../../state/tenantStore';

const WS_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api').replace(/\/api\/?$/, '') + '/ws';

const { Title } = Typography;

const TYPE_LABEL = { TRANSFER: 'Điều chuyển kho', ADVANCE: 'Ứng hàng', RETURN: 'Trả hàng' };
const TYPE_FILTER_OPTIONS = [
  { value: 'TRANSFER', label: 'Điều chuyển kho' },
  { value: 'ADVANCE', label: 'Ứng hàng' },
  { value: 'RETURN', label: 'Trả hàng' },
];
const TYPE_COLOR = { TRANSFER: 'purple', ADVANCE: 'cyan', RETURN: 'orange' };

function statusTag(record) {
  if (record.type === 'TRANSFER') {
    if (record.status === 'CLOSED') return <Tag color="green">Đã nhận hàng</Tag>;
    if (record.status === 'IN_TRANSIT') return <Tag color="blue">Đang vận chuyển</Tag>;
    if (record.status === 'REJECTED') return <Tag color="red">Đã từ chối</Tag>;
    return <Tag color="gold">Nháp</Tag>;
  }
  if (record.status === 'CLOSED') return <Tag color="green">Đã duyệt</Tag>;
  if (record.status === 'REJECTED') return <Tag color="red">Đã từ chối</Tag>;
  return <Tag color="gold">Chờ xác nhận</Tag>;
}

// Trang thai con "cho xu ly" theo tung Loai - dung de quyet dinh co hien nut Xac nhan/Tu choi hay
// khong (chi hien khi dung trang thai nay, du van hien FULL lich su moi trang thai tren bang).
function isPending(record) {
  if (record.type === 'TRANSFER') return record.status === 'IN_TRANSIT';
  return record.status === 'DRAFT';
}

// Dung chung cho ca cot "Thao tac" (nut don le) lan checkbox chon hang loat - 1 dong CHI duoc
// Xac nhan/Tu choi (don le hoac hang loat) khi dang pending VA nguoi dang nhap co quyen dung voi
// Loai cua dong do.
function canDecide(record) {
  if (!isPending(record)) return false;
  if (record.type === 'TRANSFER') return hasPermission('inventory_transfer:confirm_receive');
  if (record.type === 'ADVANCE') return hasPermission('van_sale_advance:confirm');
  return hasPermission('van_sale_return:confirm');
}

const BULK_ENDPOINT = {
  TRANSFER: { confirm: '/inventory-transfers/bulk-confirm-receive', reject: '/inventory-transfers/bulk-reject' },
  ADVANCE: { confirm: '/van-sale-advances/bulk-confirm', reject: '/van-sale-advances/bulk-reject' },
  RETURN: { confirm: '/van-sale-returns/bulk-confirm', reject: '/van-sale-returns/bulk-reject' },
};

const advanceDetailColumns = [
  { title: 'Sản phẩm', key: 'product', render: (_, d) => d.product?.name },
  { title: 'Số lượng', dataIndex: 'quantity', key: 'quantity' },
  { title: 'ĐVT', key: 'uom', render: (_, d) => d.uom?.name },
];

const transferDetailColumns = [
  { title: 'Sản phẩm', key: 'product', render: (_, d) => d.product?.name },
  { title: 'Số lượng', dataIndex: 'quantity', key: 'quantity' },
  { title: 'Số lô', dataIndex: 'batch', key: 'batch' },
  { title: 'Ghi chú', dataIndex: 'note', key: 'note' },
];

// Gop chung "Dieu chuyen kho" + "Ung hang" + "Tra hang" (App Van-Sale gui yeu cau) vao CHUNG 1
// bang duy nhat - ca 3 deu chung 1 ban chat "cho ai do xac nhan truoc khi ton kho thuc su di
// chuyen". Cot "Loai" phan biet nguon du lieu, cac cot con lai (Thong tin/Ngay tao/Thao tac) tu
// doi noi dung theo dung Loai cua tung dong.
//
// Trang nay hien FULL lich su (moi trang thai, khong loc rieng con pending nua - theo yeu cau
// nguoi dung: sau khi Xac nhan/Tu choi, phieu VAN con hien o day, chi khac la nut Xac nhan/Tu choi
// bien mat (xem isPending()) - thay vi truoc do loc het phieu da xu ly xong khoi bang. Phieu da xu
// ly xong cung dong thoi hien o trang "Chuyen hang ton kho" (Transfer/index.jsx) - 2 trang co the
// trung nhau 1 phan, dung y.
export default function TransferConfirmationPage() {
  const { selectedBranchId } = useBranch();
  const [transfers, setTransfers] = useState([]);
  const [advances, setAdvances] = useState([]);
  const [returns, setReturns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [viewRecord, setViewRecord] = useState(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  function loadData() {
    setLoading(true);
    Promise.all([
      axiosClient.get('/inventory-transfers'),
      // skipCache: giao dich tao o App (thiet bi khac) khong lam tab Web nay tu xoa cache GET 2
      // phut (axiosClient.js chi tu xoa khi CHINH tab goi POST/PUT) - luon lay du lieu moi nhat.
      axiosClient.get('/van-sale-advances', { skipCache: true }),
      axiosClient.get('/van-sale-returns', { skipCache: true }),
    ])
      .then(([transfersRes, advancesRes, returnsRes]) => {
        setTransfers(transfersRes.data.data);
        setAdvances(advancesRes.data.data);
        setReturns(returnsRes.data.data);
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadData();
  }, []);

  // Realtime: App tao yeu cau Ung hang/Tra hang moi (VanSaleAdvanceService/VanSaleReturnService.
  // create()) se phat tin hieu eventType=ADVANCE/RETURN qua /topic/inventory - nghe va tu goi lai
  // loadData(), khong can F5. Loc dung branchId cua Chi nhanh dang chon o Header.
  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;
  const selectedBranchIdRef = useRef(selectedBranchId);
  selectedBranchIdRef.current = selectedBranchId;
  useEffect(() => {
    const client = new Client({
      webSocketFactory: () => new SockJS(WS_URL),
      reconnectDelay: 5000,
      onConnect: () => {
        const REFRESH_EVENTS = [
          'ADVANCE', 'ADVANCE_CONFIRMED', 'ADVANCE_REJECTED',
          'RETURN', 'RETURN_CONFIRMED', 'RETURN_REJECTED',
        ];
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

  // Gop roi sap lai theo DUNG thoi gian tao thuc te (createdAt) - khong de nguyen cac khoi rieng
  // (het Dieu chuyen kho roi moi toi Ung hang/Tra hang) vi nhu vay 1 yeu cau moi gui van bi "ket"
  // o cuoi, duoi het cac phieu cua loai khac du cu hon that.
  const combined = [
    ...transfers.map((t) => ({ ...t, type: 'TRANSFER', key: `T-${t.id}` })),
    ...advances.map((a) => ({ ...a, type: 'ADVANCE', key: `A-${a.id}` })),
    ...returns.map((r) => ({ ...r, type: 'RETURN', key: `R-${r.id}` })),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // Dieu chuyen kho loc theo Kho DEN (buoc "kho dich xac nhan"), Ung hang/Tra hang loc theo chi
  // nhanh cua NVBH (backend tu "patch" employee.user.branch - xem VanSaleAdvanceService/
  // VanSaleReturnService.enrichResolvedBranch()).
  const filteredData = combined.filter((r) => {
    if (r.type === 'TRANSFER' && selectedBranchId && r.toWarehouse?.branch?.id !== selectedBranchId) return false;
    if (r.type !== 'TRANSFER' && selectedBranchId && r.employee?.user?.branch?.id !== selectedBranchId) return false;
    if (filterValues.type && r.type !== filterValues.type) return false;
    const keyword = searchText.trim().toLowerCase();
    if (!keyword) return true;
    return r.docNumber.toLowerCase().includes(keyword);
  });

  function handleConfirmReceive(record) {
    axiosClient
      .post(`/inventory-transfers/${record.id}/confirm-receive`)
      .then(() => {
        message.success('Đã xác nhận nhận hàng - đã cộng tồn kho đích');
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xác nhận thất bại'));
  }

  function handleConfirmAdvance(record) {
    axiosClient
      .post(`/van-sale-advances/${record.id}/confirm`)
      .then(() => {
        message.success('Đã xác nhận ứng hàng - đã chuyển tồn kho');
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xác nhận thất bại'));
  }

  function handleRejectTransfer(record) {
    axiosClient
      .post(`/inventory-transfers/${record.id}/reject`)
      .then(() => {
        message.success('Đã từ chối phiếu điều chuyển - đã hoàn trả tồn kho nguồn');
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Từ chối thất bại'));
  }

  function handleRejectAdvance(record) {
    axiosClient
      .post(`/van-sale-advances/${record.id}/reject`)
      .then(() => {
        message.success('Đã từ chối phiếu ứng hàng');
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Từ chối thất bại'));
  }

  function handleConfirmReturn(record) {
    axiosClient
      .post(`/van-sale-returns/${record.id}/confirm`)
      .then(() => {
        message.success('Đã xác nhận trả hàng - đã chuyển tồn kho');
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Xác nhận thất bại'));
  }

  function handleRejectReturn(record) {
    axiosClient
      .post(`/van-sale-returns/${record.id}/reject`)
      .then(() => {
        message.success('Đã từ chối phiếu trả hàng');
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Từ chối thất bại'));
  }

  // Xac nhan/Tu choi hang loat (checkbox) - 1 ngay co the ca ngan phieu nen can xu ly nhieu dong
  // cung luc thay vi tung dong. Chon duoc gom ca 3 Loai cung luc - tach rieng id theo Loai, moi
  // Loai goi 1 request bulk rieng (endpoint backend khac nhau), gop ket qua lai bao 1 lan.
  const selectedRecords = filteredData.filter((r) => selectedRowKeys.includes(r.key) && canDecide(r));

  function handleBulkAction(action) {
    const groups = { TRANSFER: [], ADVANCE: [], RETURN: [] };
    selectedRecords.forEach((r) => groups[r.type].push(r.id));

    const requests = Object.entries(groups)
      .filter(([, ids]) => ids.length > 0)
      .map(([type, ids]) => axiosClient.post(BULK_ENDPOINT[type][action], ids));

    if (requests.length === 0) return;

    setBulkLoading(true);
    Promise.all(requests)
      .then((results) => {
        const total = results.reduce(
          (acc, res) => {
            const r = res.data.data;
            return { success: acc.success + r.successCount, fail: acc.fail + r.failCount, errors: [...acc.errors, ...r.errors] };
          },
          { success: 0, fail: 0, errors: [] }
        );
        if (total.fail === 0) {
          message.success(`${action === 'confirm' ? 'Xác nhận' : 'Từ chối'} thành công ${total.success} phiếu`);
        } else {
          message.warning(`Thành công ${total.success} phiếu, thất bại ${total.fail} phiếu: ${total.errors.slice(0, 3).join('; ')}`);
        }
        setSelectedRowKeys([]);
        loadData();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Thao tác hàng loạt thất bại'))
      .finally(() => setBulkLoading(false));
  }

  const columns = [
    {
      title: 'Loại',
      key: 'type',
      render: (_, r) => <Tag color={TYPE_COLOR[r.type]}>{TYPE_LABEL[r.type]}</Tag>,
    },
    { title: 'Số phiếu', dataIndex: 'docNumber', key: 'docNumber' },
    {
      title: 'Thông tin',
      key: 'info',
      render: (_, r) =>
        r.type === 'TRANSFER' ? `${r.fromWarehouse?.name} → ${r.toWarehouse?.name}` : `NVBH: ${r.employee?.fullName}`,
    },
    {
      title: 'Ngày tạo',
      key: 'date',
      render: (_, r) =>
        r.type === 'TRANSFER'
          ? (r.sentAt ? r.sentAt.slice(0, 10) : '-')
          : (r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN') : '-'),
    },
    { title: 'Trạng thái', key: 'status', render: (_, r) => statusTag(r) },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_, r) => {
        const handleConfirm =
          r.type === 'TRANSFER' ? handleConfirmReceive : r.type === 'ADVANCE' ? handleConfirmAdvance : handleConfirmReturn;
        const handleReject =
          r.type === 'TRANSFER' ? handleRejectTransfer : r.type === 'ADVANCE' ? handleRejectAdvance : handleRejectReturn;
        const confirmTitle =
          r.type === 'TRANSFER'
            ? 'Xác nhận đã nhận hàng tại kho đích?'
            : r.type === 'ADVANCE'
              ? 'Xác nhận phiếu ứng hàng này?'
              : 'Xác nhận phiếu trả hàng này?';
        const confirmDesc =
          r.type === 'TRANSFER'
            ? 'Sau khi xác nhận sẽ cộng vào tồn kho đích và không thể hoàn tác.'
            : r.type === 'ADVANCE'
              ? 'Sau khi xác nhận sẽ chuyển tồn kho Main sang Van và cộng vào Kho NVBH, không thể hoàn tác.'
              : 'Sau khi xác nhận sẽ chuyển tồn kho Van sang Main và trừ Kho NVBH, không thể hoàn tác.';
        const rejectDesc =
          r.type === 'TRANSFER'
            ? 'Phiếu sẽ chuyển sang Đã từ chối, tồn kho sẽ được hoàn trả lại kho nguồn.'
            : 'Phiếu sẽ chuyển sang Đã từ chối, nhân viên sẽ nhận được thông báo.';
        return (
          <Space>
            <Button icon={<EyeOutlined />} onClick={() => setViewRecord(r)}>
              Xem
            </Button>
            {canDecide(r) ? (
              <>
                <Popconfirm title={confirmTitle} description={confirmDesc} onConfirm={() => handleConfirm(r)}>
                  <Button icon={<CheckOutlined />} type="primary" ghost>
                    Xác nhận
                  </Button>
                </Popconfirm>
                <Popconfirm title="Từ chối phiếu này?" description={rejectDesc} onConfirm={() => handleReject(r)}>
                  <Button icon={<CloseOutlined />} danger ghost>
                    Từ chối
                  </Button>
                </Popconfirm>
              </>
            ) : null}
          </Space>
        );
      },
    },
  ];

  return (
    <div>
      <Title level={3}>Xác nhận di chuyển hàng tồn kho</Title>
      <TableToolbar
        searchValue={searchText}
        onSearchChange={setSearchText}
        searchPlaceholder="Tìm theo số phiếu..."
        onReload={() => {
          loadData();
          setSearchText('');
        }}
        filters={[{ name: 'type', label: 'Loại', options: TYPE_FILTER_OPTIONS }]}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        extra={
          <Space>
            <Popconfirm
              title={`Xác nhận ${selectedRecords.length} phiếu đã chọn?`}
              description="Mỗi phiếu sẽ được xác nhận độc lập - phiếu lỗi (vd hết tồn kho) sẽ bị bỏ qua, không ảnh hưởng các phiếu còn lại."
              onConfirm={() => handleBulkAction('confirm')}
              disabled={selectedRecords.length === 0}
            >
              <Button
                icon={<CheckOutlined />}
                type="primary"
                disabled={selectedRecords.length === 0}
                loading={bulkLoading}
              >
                Xác nhận ({selectedRecords.length})
              </Button>
            </Popconfirm>
            <Popconfirm
              title={`Từ chối ${selectedRecords.length} phiếu đã chọn?`}
              description="Mỗi phiếu sẽ được từ chối độc lập - tồn kho (nếu có) sẽ được hoàn trả đúng theo từng phiếu."
              onConfirm={() => handleBulkAction('reject')}
              disabled={selectedRecords.length === 0}
            >
              <Button icon={<CloseOutlined />} danger disabled={selectedRecords.length === 0} loading={bulkLoading}>
                Từ chối ({selectedRecords.length})
              </Button>
            </Popconfirm>
          </Space>
        }
      />

      <Table
        rowKey="key"
        columns={columns}
        dataSource={filteredData}
        loading={loading}
        rowSelection={{
          selectedRowKeys,
          onChange: setSelectedRowKeys,
          getCheckboxProps: (record) => ({ disabled: !canDecide(record) }),
        }}
      />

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
              <Descriptions.Item label="Lý do" span={2}>{viewRecord.reason || '-'}</Descriptions.Item>
              <Descriptions.Item label="Ghi chú" span={2}>{viewRecord.remarks || '-'}</Descriptions.Item>
            </Descriptions>
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={viewRecord.items}
              columns={transferDetailColumns}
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
              columns={advanceDetailColumns}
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
