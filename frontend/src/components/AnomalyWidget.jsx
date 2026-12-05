import { useEffect, useState } from 'react';
import { Card, List, Tag, Spin, Alert, Typography, Space, Badge, Select, Tooltip } from 'antd';
import { AlertOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { fetchAnomalies, aiBranchCode } from '../api/aiClient';
import { useBranch } from '../contexts/BranchContext';

const { Text } = Typography;

// Widget AI-03 "Nhap/xuat bat thuong" tren trang chu (ai-services/anomaly-detection qua Gateway),
// loc theo chi nhanh dang chon o header. Moi dong la 1 CAU nghiep vu de doc ("Nhap 1.200 - cao gap
// 3,5 lan muc thuong ngay") thay vi 2 the ky thuat "Nhap | Manh". Muc thuong ngay = khoang
// expectedRange [low, high] service tinh tu chinh lich su san pham (IQR / Tukey).
const TYPE_LABEL = { IN: 'Nhập', OUT: 'Xuất', ADJUST: 'Điều chỉnh' };
const TYPE_COLOR = { IN: 'blue', OUT: 'purple', ADJUST: 'orange' };
const SEVERITY = {
  HIGH: { label: 'Rất bất thường', color: 'red' },
  MEDIUM: { label: 'Hơi bất thường', color: 'gold' },
};
const CHECK_HINT = {
  IN: 'Kiểm tra phiếu nhập có nhập nhầm số lượng / đơn vị tính không.',
  OUT: 'Kiểm tra đơn xuất có đúng không, có thất thoát hay đơn lớn bất thường.',
  ADJUST: 'Kiểm tra lý do điều chỉnh tồn kho.',
};
const PERIOD_OPTIONS = [
  { value: 7, label: '7 ngày' },
  { value: 30, label: '30 ngày' },
  { value: 90, label: '3 tháng' },
];
const fmt = (n) => Math.round(n).toLocaleString('vi-VN');

function describe(r) {
  const [rawLow, high] = r.expectedRange || [];
  const low = Math.max(rawLow ?? 0, 0);
  if (high != null && r.quantity > high) {
    const times = high > 0 ? r.quantity / high : null;
    return times && times >= 1.5
      ? `cao gấp ${times.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} lần mức thường ngày (≤ ${fmt(high)})`
      : `cao hơn mức thường ngày (≤ ${fmt(high)})`;
  }
  return `thấp hơn mức thường ngày (≥ ${fmt(low)})`;
}

// compact: ban gon o trang chu (tinh nang phu) - top 3, an mo ta dai.
export default function AnomalyWidget({ compact = false }) {
  const { selectedBranch } = useBranch();
  const [days, setDays] = useState(7);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [serviceDown, setServiceDown] = useState(null);

  useEffect(() => {
    let stale = false;
    setLoading(true);
    const to = dayjs();
    const from = to.subtract(days, 'day');
    fetchAnomalies(from.format('YYYY-MM-DD'), to.format('YYYY-MM-DD'), aiBranchCode(selectedBranch))
      .then((data) => {
        if (stale) return;
        setServiceDown(null);
        setRows(data);
      })
      .catch((err) => {
        if (stale) return;
        setRows([]);
        const body = err?.response?.data;
        setServiceDown(err?.response
          ? (body?.detail || body?.message || `Dịch vụ phát hiện bất thường báo lỗi (${err.response.status}).`)
          : 'Không kết nối được dịch vụ phát hiện bất thường.');
      })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [selectedBranch?.code, days]);

  const periodLabel = PERIOD_OPTIONS.find((p) => p.value === days)?.label || `${days} ngày`;

  const top = [...rows]
    .sort((a, b) => (a.severity === b.severity ? b.date.localeCompare(a.date) : a.severity === 'HIGH' ? -1 : 1))
    .slice(0, compact ? 3 : 5);
  const highCount = rows.filter((r) => r.severity === 'HIGH').length;
  const scope = aiBranchCode(selectedBranch) ? `${selectedBranch.code} - ${selectedBranch.name}` : 'tất cả chi nhánh';

  return (
    <Card
      title={
        <Space>
          <AlertOutlined /> Nhập/xuất bất thường (AI)
          <Tooltip title="AI học mức nhập/xuất thường ngày của từng sản phẩm từ lịch sử (phương pháp thống kê IQR/Tukey), rồi đánh dấu những ngày số lượng cao hoặc thấp khác thường để bạn kiểm tra lại.">
            <QuestionCircleOutlined style={{ color: '#8c8c8c' }} />
          </Tooltip>
          {highCount > 0 && <Badge count={highCount} title={`${highCount} lần rất bất thường`} />}
        </Space>
      }
      extra={<Link to="/ai/anomalies">Xem tất cả</Link>}
    >
      <Space style={{ display: 'flex', width: '100%', justifyContent: 'space-between', marginBottom: 12 }}>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {compact ? 'Ngày nhập/xuất khác thường lệ' : `Ngày có số lượng nhập/xuất khác hẳn thường lệ · ${scope}`}
        </Text>
        <Select size="small" value={days} onChange={setDays} options={PERIOD_OPTIONS} style={{ width: 100 }} />
      </Space>
      {serviceDown && (
        <Alert type="warning" showIcon message={serviceDown} style={{ marginBottom: 12 }} />
      )}
      {loading ? (
        <Spin tip="AI đang quét..." />
      ) : !serviceDown && (
        <>
          <Text style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
            {rows.length > 0
              ? <>Trong {periodLabel} qua có <b>{rows.length}</b> lần bất thường{highCount > 0 && <> (<Text type="danger">{highCount} lần rất bất thường</Text>)</>}:</>
              : null}
          </Text>
          <List
            size="small"
            dataSource={top}
            locale={{ emptyText: `Không có ngày nào bất thường trong ${periodLabel} qua - nhập/xuất đều ở mức bình thường.` }}
            renderItem={(r) => (
              <List.Item style={{ padding: '8px 0' }}>
                <div style={{ width: '100%' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <Text ellipsis style={{ maxWidth: compact ? 170 : 230 }} title={r.productName}>
                      {dayjs(r.date).format('DD/MM')} · <b>{r.productCode || `SP #${r.productId}`}</b>
                      {r.productName && !compact ? ` · ${r.productName}` : ''}
                    </Text>
                    <Tag color={SEVERITY[r.severity]?.color} style={{ marginRight: 0 }}>
                      {SEVERITY[r.severity]?.label || r.severity}
                    </Tag>
                  </div>
                  <Tooltip title={CHECK_HINT[r.type]}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      <Tag color={TYPE_COLOR[r.type]} style={{ fontSize: 11, lineHeight: '16px', padding: '0 4px' }}>
                        {TYPE_LABEL[r.type] || r.type}
                      </Tag>
                      {fmt(r.quantity)} — {describe(r)}
                    </Text>
                  </Tooltip>
                </div>
              </List.Item>
            )}
          />
        </>
      )}
    </Card>
  );
}
