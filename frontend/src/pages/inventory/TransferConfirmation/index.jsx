import { useEffect, useRef, useState } from 'react';
import { Typography, Button, Table, Tag, Space, Popconfirm, message, Modal, Descriptions } from 'antd';
import { CheckOutlined, CloseOutlined, EyeOutlined } from '@ant-design/icons';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import TableToolbar from '../../../components/TableToolbar';
import axiosClient from '../../../api/axiosClient';
import { hasPermission } from '../../../utils/auth';
import { useBranch } from '../../../contexts/BranchContext';

const WS_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api').replace(/\/api\/?$/, '') + '/ws';

const { Title } = Typography;

const TYPE_LABEL = { TRANSFER: 'Điều chuyển kho', ADVANCE: 'Ứng hàng' };
const TYPE_FILTER_OPTIONS = [
  { value: 'TRANSFER', label: 'Điều chuyển kho' },
  { value: 'ADVANCE', label: 'Ứng hàng' },
];

function statusTag(record) {
  if (record.type === 'TRANSFER') {
    if (record.status === 'CLOSED') return <Tag color="green">Đã nhận hàng</Tag>;
    if (record.status === 'IN_TRANSIT') return <Tag color="blue">Đang vận chuyển</Tag>;
    return <Tag color="gold">Nháp</Tag>;
  }
  return record.status === 'CLOSED' ? <Tag color="green">Đã duyệt</Tag> : <Tag color="gold">Chờ xác nhận</Tag>;
}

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

// Gop chung "Dieu chuyen kho" (2 kho thuong) + "Ung hang" (App Van-Sale gui yeu cau) vao CHUNG 1
// bang duy nhat (theo yeu cau nguoi dung - truoc do tach Tab rieng, sau doi lai gop thang khong
// con Tab nua) - ca 2 deu chung 1 ban chat "cho ai do xac nhan truoc khi ton kho thuc su di
// chuyen". Cot "Loai" phan biet 2 nguon du lieu khac nhau (InventoryTransfer vs VanSaleAdvance),
// cac cot con lai (Thong tin/Ngay tao/Thao tac) tu doi noi dung theo dung Loai cua tung dong.
//
// Trang nay CHI la hang doi cho xu ly (Xem + Xac nhan/Tu choi) - Dieu chuyen kho chi hien dong
// IN_TRANSIT (cho kho dich quyet dinh), Ung hang chi hien dong DRAFT (cho thu kho quyet dinh).
// Sau khi Xac nhan/Tu choi, dong do bien mat khoi day (doi trang thai, khong con IN_TRANSIT/DRAFT
// nua) - voi Dieu chuyen kho, ket qua (CLOSED/REJECTED) duoc xem lai o trang "Chuyen hang ton kho"
// (Transfer/index.jsx) vi do la noi giu lich su day du cua loai nay.
export default function TransferConfirmationPage() {
  const { selectedBranchId } = useBranch();
  const [transfers, setTransfers] = useState([]);
  const [advances, setAdvances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [viewRecord, setViewRecord] = useState(null);

  function loadData() {
    setLoading(true);
    Promise.all([
      axiosClient.get('/inventory-transfers'),
      // skipCache: giao dich tao o App (thiet bi khac) khong lam tab Web nay tu xoa cache GET 2
      // phut (axiosClient.js chi tu xoa khi CHINH tab goi POST/PUT) - luon lay du lieu moi nhat.
      axiosClient.get('/van-sale-advances', { skipCache: true }),
    ])
      .then(([transfersRes, advancesRes]) => {
        setTransfers(transfersRes.data.data.filter((t) => t.status === 'IN_TRANSIT'));
        setAdvances(advancesRes.data.data.filter((a) => a.status === 'DRAFT'));
      })
      .catch((err) => message.error(err.response?.data?.message || 'Không tải được dữ liệu'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadData();
  }, []);

  // Realtime: App tao yeu cau Ung hang moi (VanSaleAdvanceService.create()) se phat tin hieu
  // eventType=ADVANCE qua /topic/inventory - nghe va tu goi lai loadData(), khong can F5. Loc dung
  // branchId cua Chi nhanh dang chon o Header (xem InventoryEventPublisher o backend).
  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;
  const selectedBranchIdRef = useRef(selectedBranchId);
  selectedBranchIdRef.current = selectedBranchId;
  useEffect(() => {
    const client = new Client({
      webSocketFactory: () => new SockJS(WS_URL),
      reconnectDelay: 5000,
      onConnect: () => {
        client.subscribe('/topic/inventory', (msg) => {
          const { eventType, branchId } = JSON.parse(msg.body);
          if (eventType !== 'ADVANCE') return;
          if (branchId != null && Number(branchId) !== selectedBranchIdRef.current) return;
          loadDataRef.current();
        });
      },
    });
    client.activate();
    return () => client.deactivate();
  }, []);

  // Gop roi sap lai theo DUNG thoi gian tao thuc te (createdAt) - khong de nguyen 2 khoi rieng
  // (het Dieu chuyen kho roi moi toi Ung hang) vi nhu vay 1 yeu cau moi gui van bi "ket" o cuoi,
  // duoi het cac phieu cua loai kia du cu hon that.
  const combined = [
    ...transfers.map((t) => ({ ...t, type: 'TRANSFER', key: `T-${t.id}` })),
    ...advances.map((a) => ({ ...a, type: 'ADVANCE', key: `A-${a.id}` })),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // Dieu chuyen kho loc theo Kho DEN (buoc "kho dich xac nhan"), Ung hang loc theo chi nhanh cua
  // NVBH (backend tu "patch" employee.user.branch - xem VanSaleAdvanceService.enrichResolvedBranch()).
  const filteredData = combined.filter((r) => {
    if (r.type === 'TRANSFER' && selectedBranchId && r.toWarehouse?.branch?.id !== selectedBranchId) return false;
    if (r.type === 'ADVANCE' && selectedBranchId && r.employee?.user?.branch?.id !== selectedBranchId) return false;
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

  const columns = [
    {
      title: 'Loại',
      key: 'type',
      render: (_, r) => <Tag color={r.type === 'TRANSFER' ? 'purple' : 'cyan'}>{TYPE_LABEL[r.type]}</Tag>,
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
        const isTransfer = r.type === 'TRANSFER';
        const canDecide = isTransfer
          ? hasPermission('inventory_transfer:confirm_receive')
          : hasPermission('van_sale_advance:confirm');
        return (
          <Space>
            <Button icon={<EyeOutlined />} onClick={() => setViewRecord(r)}>
              Xem
            </Button>
            {canDecide ? (
              <>
                <Popconfirm
                  title={isTransfer ? 'Xác nhận đã nhận hàng tại kho đích?' : 'Xác nhận phiếu ứng hàng này?'}
                  description={
                    isTransfer
                      ? 'Sau khi xác nhận sẽ cộng vào tồn kho đích và không thể hoàn tác.'
                      : 'Sau khi xác nhận sẽ chuyển tồn kho Main sang Van và cộng vào Kho NVBH, không thể hoàn tác.'
                  }
                  onConfirm={() => (isTransfer ? handleConfirmReceive(r) : handleConfirmAdvance(r))}
                >
                  <Button icon={<CheckOutlined />} type="primary" ghost>
                    Xác nhận
                  </Button>
                </Popconfirm>
                <Popconfirm
                  title="Từ chối phiếu này?"
                  description={
                    isTransfer
                      ? 'Phiếu sẽ chuyển sang Đã từ chối, tồn kho sẽ được hoàn trả lại kho nguồn.'
                      : 'Phiếu sẽ chuyển sang Đã từ chối, nhân viên sẽ nhận được thông báo.'
                  }
                  onConfirm={() => (isTransfer ? handleRejectTransfer(r) : handleRejectAdvance(r))}
                >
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
      />

      <Table rowKey="key" columns={columns} dataSource={filteredData} loading={loading} />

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
        {viewRecord && viewRecord.type === 'ADVANCE' && (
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
