import { useState, useCallback } from 'react';
import { Button, Spin, Alert, Typography, Space, Tag, Select } from 'antd';
import { ReloadOutlined, TableOutlined, BarChartOutlined } from '@ant-design/icons';
import PivotTableUI from 'react-pivottable/PivotTableUI';
import TableRenderers from 'react-pivottable/TableRenderers';
import 'react-pivottable/pivottable.css';

const { Text } = Typography;

const REPORTS_URL = import.meta.env.VITE_REPORTS_API_URL || 'http://localhost:8005';

// Cấu hình mặc định khi mở trang: Tháng × Danh mục → Tổng Doanh số
const DEFAULT_STATE = {
  rows: ['Tháng'],
  cols: ['Danh mục'],
  aggregatorName: 'Sum',
  vals: ['Doanh số'],
  rendererName: 'Table',
};

// Preset nhanh để NPP chọn góc nhìn thường dùng
const PRESETS = [
  {
    label: 'Doanh số theo Tháng × Danh mục',
    icon: '📅',
    state: { rows: ['Tháng'], cols: ['Danh mục'], aggregatorName: 'Sum', vals: ['Doanh số'], rendererName: 'Table' },
  },
  {
    label: 'Top sản phẩm theo Chi nhánh',
    icon: '🏪',
    state: { rows: ['Tên sản phẩm'], cols: ['Chi nhánh / NPP'], aggregatorName: 'Sum', vals: ['Doanh số'], rendererName: 'Table Heatmap' },
  },
  {
    label: 'Nhân viên bán hàng theo Tháng',
    icon: '👤',
    state: { rows: ['Nhân viên bán hàng'], cols: ['Tháng'], aggregatorName: 'Sum', vals: ['Doanh số'], rendererName: 'Table' },
  },
  {
    label: 'Khách hàng × Danh mục',
    icon: '🤝',
    state: { rows: ['Tên khách hàng'], cols: ['Danh mục'], aggregatorName: 'Sum', vals: ['Doanh số sau thuế'], rendererName: 'Table Heatmap' },
  },
  {
    label: 'Số lượng theo Kho × Sản phẩm',
    icon: '📦',
    state: { rows: ['Kho xuất'], cols: ['Danh mục'], aggregatorName: 'Sum', vals: ['Số lượng'], rendererName: 'Table' },
  },
];

export default function CubeReport() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [pivotState, setPivotState] = useState(DEFAULT_STATE);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${REPORTS_URL}/reports/pivot/sales`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setData(json.rows || []);
      setFetchedAt(new Date());
    } catch (e) {
      setError('Không lấy được dữ liệu: ' + e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const applyPreset = (preset) => {
    setPivotState((prev) => ({ ...prev, ...preset.state }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 130px)', overflow: 'hidden', background: '#f0f2f5' }}>
      {/* ── Header bar ── */}
      <div style={{
        background: '#1a3877', color: '#fff', padding: '10px 16px',
        display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
      }}>
        <TableOutlined style={{ fontSize: 18 }} />
        <span style={{ fontWeight: 700, fontSize: 15, letterSpacing: 1 }}>BÁO CÁO CUBE — BÁN HÀNG (REALTIME)</span>
        <div style={{ flex: 1 }} />
        {fetchedAt && (
          <Text style={{ color: '#a8c4f0', fontSize: 12 }}>
            Cập nhật: {fetchedAt.toLocaleTimeString('vi-VN')}
          </Text>
        )}
        {data.length > 0 && (
          <Tag color="green" style={{ fontSize: 12 }}>{data.length.toLocaleString()} dòng</Tag>
        )}
        <Button
          icon={<ReloadOutlined />}
          onClick={fetchData}
          loading={loading}
          style={{ background: '#2451a3', borderColor: '#2451a3', color: '#fff' }}
        >
          {data.length === 0 ? 'Tải dữ liệu' : 'Làm mới'}
        </Button>
      </div>

      {/* ── Preset bar ── */}
      <div style={{
        background: '#fff', borderBottom: '1px solid #e0e0e0',
        padding: '8px 16px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0,
      }}>
        <Text style={{ color: '#888', fontSize: 12, marginRight: 4 }}>Góc nhìn nhanh:</Text>
        {PRESETS.map((p) => (
          <Button
            key={p.label}
            size="small"
            onClick={() => applyPreset(p)}
            style={{ fontSize: 12 }}
          >
            {p.icon} {p.label}
          </Button>
        ))}
      </div>

      {/* ── Main area ── */}
      <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
        {error && <Alert type="error" message={error} style={{ marginBottom: 12 }} />}

        {!fetchedAt && !loading && (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            height: '60%', gap: 16, color: '#888',
          }}>
            <BarChartOutlined style={{ fontSize: 56, color: '#1a3877', opacity: 0.3 }} />
            <Text style={{ fontSize: 16, color: '#555' }}>Nhấn <b>"Tải dữ liệu"</b> để bắt đầu phân tích</Text>
            <Text style={{ fontSize: 13, color: '#888' }}>
              Dữ liệu được lấy trực tiếp từ hệ thống (realtime) — không cần chờ ETL
            </Text>
            <Button type="primary" icon={<ReloadOutlined />} onClick={fetchData} size="large"
              style={{ background: '#1a3877', borderColor: '#1a3877' }}>
              Tải dữ liệu ngay
            </Button>
          </div>
        )}

        {loading && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50%' }}>
            <Spin size="large" tip="Đang tải dữ liệu từ OLTP..." />
          </div>
        )}

        {!loading && data.length > 0 && (
          <div style={{ background: '#fff', borderRadius: 8, padding: 16, minWidth: 'max-content' }}>
            <PivotTableUI
              data={data}
              onChange={(s) => setPivotState(s)}
              renderers={TableRenderers}
              {...pivotState}
            />
          </div>
        )}
      </div>
    </div>
  );
}
