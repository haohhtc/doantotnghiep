import { useState, useCallback } from 'react';
import { Button, Spin, Alert, Typography, Tag } from 'antd';
import { ReloadOutlined, TableOutlined, BarChartOutlined } from '@ant-design/icons';
import PivotTableUI from 'react-pivottable/PivotTableUI';
import TableRenderers from 'react-pivottable/TableRenderers';
import 'react-pivottable/pivottable.css';

const { Text } = Typography;

const REPORTS_URL = import.meta.env.VITE_REPORTS_API_URL || 'http://localhost:8005';

const DEFAULT_STATE = {
  rows: ['Thang'],
  cols: ['Danh muc'],
  aggregatorName: 'Sum',
  vals: ['Doanh so'],
  rendererName: 'Table',
};

const PRESETS = [
  {
    label: 'Doanh so theo Thang x Danh muc',
    icon: '📅',
    state: { rows: ['Thang'], cols: ['Danh muc'], aggregatorName: 'Sum', vals: ['Doanh so'], rendererName: 'Table' },
  },
  {
    label: 'Top SP theo Chi nhanh',
    icon: '🏪',
    state: { rows: ['Ten san pham'], cols: ['Chi nhanh NPP'], aggregatorName: 'Sum', vals: ['Doanh so'], rendererName: 'Table Heatmap' },
  },
  {
    label: 'Nhan vien BH theo Thang',
    icon: '👤',
    state: { rows: ['Nhan vien ban hang'], cols: ['Thang'], aggregatorName: 'Sum', vals: ['Doanh so'], rendererName: 'Table' },
  },
  {
    label: 'Khach hang x Danh muc',
    icon: '🤝',
    state: { rows: ['Ten khach hang'], cols: ['Danh muc'], aggregatorName: 'Sum', vals: ['Doanh so sau thue'], rendererName: 'Table Heatmap' },
  },
  {
    label: 'So luong theo Kho x SP',
    icon: '📦',
    state: { rows: ['Kho xuat'], cols: ['Danh muc'], aggregatorName: 'Sum', vals: ['So luong'], rendererName: 'Table' },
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
      setError('Khong lay duoc du lieu: ' + e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const applyPreset = (preset) => {
    setPivotState((prev) => ({ ...prev, ...preset.state }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 130px)', overflow: 'hidden', background: '#f0f2f5' }}>
      {/* Header */}
      <div style={{
        background: '#1a3877', color: '#fff', padding: '10px 16px',
        display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
      }}>
        <TableOutlined style={{ fontSize: 18 }} />
        <span style={{ fontWeight: 700, fontSize: 15, letterSpacing: 1 }}>BAO CAO CUBE - BAN HANG (REALTIME)</span>
        <div style={{ flex: 1 }} />
        {fetchedAt && (
          <Text style={{ color: '#a8c4f0', fontSize: 12 }}>
            Cap nhat: {fetchedAt.toLocaleTimeString('vi-VN')}
          </Text>
        )}
        {data.length > 0 && (
          <Tag color="green" style={{ fontSize: 12 }}>{data.length.toLocaleString()} dong</Tag>
        )}
        <Button
          icon={<ReloadOutlined />}
          onClick={fetchData}
          loading={loading}
          style={{ background: '#2451a3', borderColor: '#2451a3', color: '#fff' }}
        >
          {data.length === 0 ? 'Tai du lieu' : 'Lam moi'}
        </Button>
      </div>

      {/* Preset bar */}
      <div style={{
        background: '#fff', borderBottom: '1px solid #e0e0e0',
        padding: '8px 16px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0,
      }}>
        <Text style={{ color: '#888', fontSize: 12, marginRight: 4 }}>Goc nhin nhanh:</Text>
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

      {/* Main */}
      <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
        {error && <Alert type="error" message={error} style={{ marginBottom: 12 }} />}

        {!fetchedAt && !loading && (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            height: '60%', gap: 16,
          }}>
            <BarChartOutlined style={{ fontSize: 56, color: '#1a3877', opacity: 0.3 }} />
            <Text style={{ fontSize: 16, color: '#555' }}>Nhan <b>"Tai du lieu"</b> de bat dau phan tich</Text>
            <Text style={{ fontSize: 13, color: '#888' }}>
              Du lieu lay truc tiep tu he thong (realtime) — khong can cho ETL
            </Text>
            <Button type="primary" icon={<ReloadOutlined />} onClick={fetchData} size="large"
              style={{ background: '#1a3877', borderColor: '#1a3877' }}>
              Tai du lieu ngay
            </Button>
          </div>
        )}

        {loading && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50%' }}>
            <Spin size="large" tip="Dang tai du lieu tu OLTP..." />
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
