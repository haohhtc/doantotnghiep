import { reportHeaders } from '../../../api/reportsClient';
import { useState, useMemo, useCallback, useEffect } from 'react';
import { hasPermission, isHeadOffice } from '../../../utils/auth';
import {
  Button, Select, Typography, Tag, Spin, Alert, Table, Divider, Badge,
} from 'antd';
import {
  ArrowLeftOutlined, ReloadOutlined, FilterOutlined, AppstoreOutlined,
  InboxOutlined, SwapOutlined, DownloadOutlined, BarChartOutlined,
} from '@ant-design/icons';
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

const { Title, Text } = Typography;
const REPORTS_URL = import.meta.env.VITE_REPORTS_URL || 'http://localhost:8005';

const fmtDate = (v) => (v ? String(v).slice(0, 10) : '—');
const fmtNum  = (v) => (v == null ? '—' : Number(v).toLocaleString('vi-VN'));
const fmtCur  = (v) => (v == null ? '—' : Number(v).toLocaleString('vi-VN', { minimumFractionDigits: 0 }));
const fmtM    = (v) => (v == null ? '—' : (Number(v) / 1_000_000).toFixed(1));

const C   = ['#52c41a', '#1677ff', '#fa8c16', '#13c2c2', '#722ed1', '#eb2f96'];
const PIE_STATUS = { 'Du hang': '#52c41a', 'Ton thap': '#faad14', 'Het hang': '#ff4d4f' };
const DEFAULT_PIE = ['#52c41a', '#faad14', '#ff4d4f', '#1677ff', '#13c2c2'];

// ─── helpers ───────────────────────────────────────────────────────────────
function groupSum(data, keyFn, valFn) {
  const map = {};
  for (const r of data) {
    const k = keyFn(r);
    if (k == null) continue;
    map[k] = (map[k] || 0) + (Number(valFn(r)) || 0);
  }
  return Object.entries(map).map(([name, value]) => ({ name, value }));
}

function groupCount(data, keyFn, countFn) {
  const map = {};
  const sets = {};
  for (const r of data) {
    const k = keyFn(r);
    if (k == null) continue;
    if (!sets[k]) sets[k] = new Set();
    const cv = countFn(r);
    if (cv != null) sets[k].add(cv);
    map[k] = (map[k] || 0) + 1;
  }
  if (countFn) {
    return Object.entries(sets).map(([name, s]) => ({ name, value: s.size }));
  }
  return Object.entries(map).map(([name, value]) => ({ name, value }));
}

// ─── card configs ──────────────────────────────────────────────────────────
const CARD_CONFIGS = {
  ton_kho_hien_tai: {
    endpoint: '/reports/tonkho',
    columns: [
      { dataIndex: 'snapshot_date',        title: 'Ngày snapshot',  width: 115, render: fmtDate },
      { dataIndex: 'product_code',         title: 'Mã SP',          width: 90,  ellipsis: true },
      { dataIndex: 'product_name',         title: 'Tên SP',         width: 220, ellipsis: true },
      { dataIndex: 'category_name',        title: 'Danh mục',       width: 130, ellipsis: true },
      { dataIndex: 'parent_category_name', title: 'Ngành hàng',     width: 130, ellipsis: true },
      { dataIndex: 'warehouse_code',       title: 'Mã kho',         width: 90,  ellipsis: true },
      { dataIndex: 'warehouse_name',       title: 'Tên kho',        width: 180, ellipsis: true },
      { dataIndex: 'warehouse_type',       title: 'Loại kho',       width: 90,  ellipsis: true },
      { dataIndex: 'branch_name',          title: 'Chi nhánh',      width: 160, ellipsis: true },
      { dataIndex: 'quantity_on_hand',     title: 'Tồn kho (SL)',   width: 115, align: 'right', render: fmtNum },
      { dataIndex: 'avg_unit_price',       title: 'Đơn giá TB',     width: 120, align: 'right', render: fmtCur },
      { dataIndex: 'inventory_value',      title: 'Giá trị tồn',   width: 140, align: 'right', render: fmtCur },
      { dataIndex: 'stock_status',         title: 'Trạng thái',     width: 110, ellipsis: true },
    ],
    slicers: [
      { key: 'category_name',  label: 'Danh mục SP' },
      { key: 'stock_status',   label: 'Trạng thái tồn' },
      { key: 'warehouse_name', label: 'Kho' },
      { key: 'warehouse_type', label: 'Loại kho' },
    ],
  },
  bien_dong_kho: {
    endpoint: '/reports/tonkho-movement',
    columns: [
      { dataIndex: 'txn_date',          title: 'Ngày GD',       width: 100, render: fmtDate },
      { dataIndex: 'txn_type_vn',       title: 'Loại GD',       width: 110, ellipsis: true },
      { dataIndex: 'reference_type_vn', title: 'Loại chứng từ', width: 160, ellipsis: true },
      { dataIndex: 'product_code',      title: 'Mã SP',         width: 90,  ellipsis: true },
      { dataIndex: 'product_name',      title: 'Tên SP',        width: 220, ellipsis: true },
      { dataIndex: 'category_name',     title: 'Danh mục',      width: 130, ellipsis: true },
      { dataIndex: 'warehouse_code',    title: 'Mã kho',        width: 90,  ellipsis: true },
      { dataIndex: 'warehouse_name',    title: 'Tên kho',       width: 180, ellipsis: true },
      { dataIndex: 'warehouse_type',    title: 'Loại kho',      width: 90,  ellipsis: true },
      { dataIndex: 'quantity',          title: 'Số lượng',      width: 110, align: 'right', render: fmtNum },
    ],
    slicers: [
      { key: 'reference_type_vn', label: 'Loại chứng từ' },
      { key: 'txn_type_vn',       label: 'Loại giao dịch' },
      { key: 'warehouse_name',    label: 'Kho' },
    ],
  },
  nhap_kho: {
    endpoint: '/reports/tonkho-movement',
    preFilter: (r) => {
      const t = (r.txn_type_vn || '').toLowerCase();
      return t.includes('nhap') || t.includes('nhập');
    },
    columns: [
      { dataIndex: 'txn_date',          title: 'Ngày nhập',     width: 100, render: fmtDate },
      { dataIndex: 'reference_type_vn', title: 'Loại chứng từ', width: 160, ellipsis: true },
      { dataIndex: 'product_code',      title: 'Mã SP',         width: 90,  ellipsis: true },
      { dataIndex: 'product_name',      title: 'Tên SP',        width: 220, ellipsis: true },
      { dataIndex: 'category_name',     title: 'Danh mục',      width: 130, ellipsis: true },
      { dataIndex: 'warehouse_code',    title: 'Mã kho',        width: 90,  ellipsis: true },
      { dataIndex: 'warehouse_name',    title: 'Tên kho',       width: 180, ellipsis: true },
      { dataIndex: 'quantity',          title: 'Số lượng',      width: 110, align: 'right', render: fmtNum },
    ],
    slicers: [
      { key: 'product_name',      label: 'Sản phẩm' },
      { key: 'warehouse_name',    label: 'Kho' },
      { key: 'reference_type_vn', label: 'Loại chứng từ' },
    ],
  },
};

const DASHBOARD_IDS = new Set(['dashboard_tonkho']);

const REPORT_CARDS = [
  { id: 'dashboard_tonkho', perm: 'report_kho:dashboard_tonkho', title: 'DASHBOARD TỒN KHO', tag: 'Dashboard',
    icon: <BarChartOutlined style={{ fontSize: 28 }} />, color: '#1677ff',
    desc: 'Tổng quan tình hình tồn kho: giá trị, số lượng, trạng thái theo kho và danh mục' },
  { id: 'ton_kho_hien_tai', perm: 'report_kho:ton_kho_hien_tai', title: '5.2.1 TỒN KHO HIỆN TẠI', tag: 'Tồn kho',
    icon: <InboxOutlined style={{ fontSize: 28 }} />, color: '#52c41a',
    desc: 'Tồn kho hiện tại theo sản phẩm, kho, danh mục và trạng thái tồn' },
  { id: 'bien_dong_kho',    perm: 'report_kho:bien_dong_kho',    title: '5.2.2 BIẾN ĐỘNG KHO', tag: 'Biến động',
    icon: <SwapOutlined style={{ fontSize: 28 }} />, color: '#fa8c16',
    desc: 'Lịch sử nhập / xuất / chuyển kho theo sản phẩm và loại giao dịch' },
  { id: 'nhap_kho',         perm: 'report_kho:nhap_kho',         title: '5.2.3 NHẬP KHO', tag: 'Biến động',
    icon: <DownloadOutlined style={{ fontSize: 28 }} />, color: '#13c2c2',
    desc: 'Chi tiết các phiếu nhập kho theo sản phẩm, kho và loại chứng từ' },
];

const canViewCard = (card) => isHeadOffice() || hasPermission(card.perm);

// ─── chart card wrapper ────────────────────────────────────────────────────
function ChartCard({ title, children, flex }) {
  return (
    <div style={{
      flex: flex || 1, minWidth: 0, background: '#fff', borderRadius: 8,
      border: '1px solid #e8e8e8', padding: '12px 14px',
    }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#555', marginBottom: 10,
        textTransform: 'uppercase', letterSpacing: '0.5px' }}>{title}</div>
      {children}
    </div>
  );
}

function ChartTip({ active, payload, label, money }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: '#fff', border: '1px solid #eee', borderRadius: 6,
      padding: '6px 10px', fontSize: 12 }}>
      {label && <div style={{ fontWeight: 700, marginBottom: 3 }}>{label}</div>}
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.fill || p.color }}>
          {p.name}: <b>{money ? fmtM(p.value) + ' tr' : fmtNum(p.value)}</b>
        </div>
      ))}
    </div>
  );
}

function SlicerDropdown({ label, options, value, onChange }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: '#666', marginBottom: 3,
        textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</div>
      <Select mode="multiple" allowClear size="small" placeholder="Tất cả"
        style={{ width: '100%' }} options={options} value={value} onChange={onChange}
        maxTagCount={1} showSearch
        filterOption={(q, o) => (o?.label || '').toLowerCase().includes(q.toLowerCase())} />
    </div>
  );
}

// ─── TONKHO DASHBOARD ──────────────────────────────────────────────────────
function TonkhoDashboard() {
  const [rawData, setRawData]   = useState([]);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState(null);
  const [slicers, setSlicers]   = useState({ year: [], month: [], warehouse: [], warehouseType: [], category: [] });

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`${REPORTS_URL}/reports/tonkho`, { headers: reportHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      setRawData(j.rows || []);
    } catch (e) { setError('Không lấy được dữ liệu: ' + e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const setSlicer = (key) => (val) => setSlicers((s) => ({ ...s, [key]: val }));

  // Build slicer option lists
  const opts = useMemo(() => ({
    year:          [...new Set(rawData.map((r) => r.snapshot_year).filter(Boolean))].sort().map((v) => ({ label: String(v), value: v })),
    month:         [...new Set(rawData.map((r) => r.snapshot_month).filter(Boolean))].sort((a,b)=>a-b).map((v) => ({ label: `Tháng ${v}`, value: v })),
    warehouse:     [...new Set(rawData.map((r) => r.warehouse_name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map((v) => ({ label: v, value: v })),
    warehouseType: [...new Set(rawData.map((r) => r.warehouse_type).filter(Boolean))].sort().map((v) => ({ label: v, value: v })),
    category:      [...new Set(rawData.map((r) => r.category_name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map((v) => ({ label: v, value: v })),
  }), [rawData]);

  // Apply slicers
  const data = useMemo(() => rawData.filter((r) => {
    if (slicers.year.length          && !slicers.year.includes(r.snapshot_year))    return false;
    if (slicers.month.length         && !slicers.month.includes(r.snapshot_month))  return false;
    if (slicers.warehouse.length     && !slicers.warehouse.includes(r.warehouse_name)) return false;
    if (slicers.warehouseType.length && !slicers.warehouseType.includes(r.warehouse_type)) return false;
    if (slicers.category.length      && !slicers.category.includes(r.category_name)) return false;
    return true;
  }), [rawData, slicers]);

  // Aggregations
  const byProductQty  = useMemo(() => groupSum(data, r=>r.product_name, r=>r.quantity_on_hand).sort((a,b)=>b.value-a.value).slice(0,10), [data]);
  const byCategoryQty = useMemo(() => groupSum(data, r=>r.category_name, r=>r.quantity_on_hand).sort((a,b)=>b.value-a.value), [data]);
  const byWarehouseQty= useMemo(() => groupSum(data, r=>r.warehouse_name, r=>r.quantity_on_hand).sort((a,b)=>b.value-a.value), [data]);
  const byProductVal  = useMemo(() => groupSum(data, r=>r.product_name, r=>r.inventory_value).sort((a,b)=>b.value-a.value).slice(0,10), [data]);
  const byStatusQty   = useMemo(() => groupSum(data, r=>r.stock_status, r=>r.quantity_on_hand), [data]);
  const byWhTypeVal   = useMemo(() => groupSum(data, r=>r.warehouse_type, r=>r.inventory_value).sort((a,b)=>b.value-a.value), [data]);

  const kpi = useMemo(() => ({
    sku:   new Set(data.map((r) => r.product_code)).size,
    qty:   data.reduce((s, r) => s + (Number(r.quantity_on_hand) || 0), 0),
    val:   data.reduce((s, r) => s + (Number(r.inventory_value)  || 0), 0),
  }), [data]);

  if (loading) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Spin tip="Đang tải dashboard..." />
    </div>
  );
  if (error) return (
    <div style={{ padding: 24 }}>
      <Alert type="error" message={error} action={<Button size="small" onClick={load}>Thử lại</Button>} showIcon />
    </div>
  );

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      {/* Left slicers */}
      <div style={{ width: 200, flexShrink: 0, borderRight: '1px solid #e8e8e8',
        padding: '14px 12px', overflowY: 'auto', background: '#fafafa' }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: '#1a3877', marginBottom: 12,
          letterSpacing: 1, textTransform: 'uppercase' }}>Bộ lọc</div>
        <SlicerDropdown label="Năm"      options={opts.year}          value={slicers.year}          onChange={setSlicer('year')} />
        <SlicerDropdown label="Tháng"    options={opts.month}         value={slicers.month}         onChange={setSlicer('month')} />
        <SlicerDropdown label="Kho"      options={opts.warehouse}     value={slicers.warehouse}     onChange={setSlicer('warehouse')} />
        <SlicerDropdown label="Loại kho" options={opts.warehouseType} value={slicers.warehouseType} onChange={setSlicer('warehouseType')} />
        <SlicerDropdown label="Danh mục" options={opts.category}      value={slicers.category}      onChange={setSlicer('category')} />
        {Object.values(slicers).some(v=>v.length>0) && (
          <Button size="small" type="link" style={{ padding: 0, fontSize: 11 }}
            onClick={() => setSlicers({ year:[], month:[], warehouse:[], warehouseType:[], category:[] })}>
            Xóa bộ lọc
          </Button>
        )}
      </div>

      {/* Chart area */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 16, background: '#f0f2f5' }}>
        {/* Title */}
        <div style={{ fontWeight: 800, fontSize: 15, color: '#1a3877', marginBottom: 12,
          letterSpacing: 0.5, textTransform: 'uppercase' }}>
          Dashboard Tồn kho
        </div>

        {/* KPI row */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          {[
            { label: 'Tổng SKU', value: fmtNum(kpi.sku), color: '#1677ff' },
            { label: 'Tổng tồn kho', value: fmtNum(Math.round(kpi.qty)), sub: 'đơn vị', color: '#52c41a' },
            { label: 'Giá trị tồn kho', value: fmtM(kpi.val) + ' tr', sub: 'VNĐ', color: '#fa8c16' },
          ].map((k) => (
            <div key={k.label} style={{ flex: 1, minWidth: 130, background: '#fff', borderRadius: 8,
              border: '1px solid #e8e8e8', padding: '12px 14px' }}>
              <div style={{ fontSize: 10, color: '#888', fontWeight: 700, textTransform: 'uppercase',
                letterSpacing: '0.5px', marginBottom: 2 }}>{k.label}</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: k.color }}>{k.value}</div>
              {k.sub && <div style={{ fontSize: 10, color: '#bbb' }}>{k.sub}</div>}
            </div>
          ))}
        </div>

        {/* Row 1: Product/Qty | Category/Qty | Warehouse/Qty */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
          <ChartCard title="Sản phẩm — Tồn kho (SL, top 10)" flex={3}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byProductQty} layout="vertical" margin={{ left: 8, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={fmtNum} />
                <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 10 }} />
                <Tooltip content={<ChartTip />} />
                <Bar dataKey="value" name="Tồng tồn (SL)" fill={C[0]} radius={[0,3,3,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Danh mục — Tồn kho (SL)" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={byCategoryQty} dataKey="value" nameKey="name"
                  cx="50%" cy="50%" outerRadius={90} innerRadius={40}
                  label={({ name, percent }) => `${(percent*100).toFixed(0)}%`} labelLine={false}>
                  {byCategoryQty.map((_, i) => <Cell key={i} fill={C[i % C.length]} />)}
                </Pie>
                <Tooltip formatter={(v, n) => [fmtNum(Math.round(v)), n]} />
                <Legend iconSize={10} wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Kho — Tồn kho (SL)" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byWarehouseQty} margin={{ left: 0, right: 10, bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 9 }} angle={-30} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={fmtNum} />
                <Tooltip content={<ChartTip />} />
                <Bar dataKey="value" name="Tồng tồn (SL)" fill={C[1]} radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Row 2: Product/Value | Status/Qty | WarehouseType/Value */}
        <div style={{ display: 'flex', gap: 10 }}>
          <ChartCard title="Sản phẩm — Giá trị tồn (triệu đồng, top 10)" flex={3}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byProductVal} layout="vertical" margin={{ left: 8, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(v) => (v/1e6).toFixed(0)} />
                <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 10 }} />
                <Tooltip content={<ChartTip money />} />
                <Bar dataKey="value" name="Giá trị tồn" fill={C[2]} radius={[0,3,3,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Trạng thái — Tồn kho (SL)" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={byStatusQty} dataKey="value" nameKey="name"
                  cx="50%" cy="50%" outerRadius={90} innerRadius={40}
                  label={({ name, percent }) => `${(percent*100).toFixed(0)}%`} labelLine={false}>
                  {byStatusQty.map((e, i) => (
                    <Cell key={i} fill={PIE_STATUS[e.name] || DEFAULT_PIE[i % DEFAULT_PIE.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v, n) => [fmtNum(Math.round(v)), n]} />
                <Legend iconSize={10} wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Loại kho — Giá trị tồn (triệu đồng)" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byWhTypeVal} margin={{ left: 0, right: 10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => (v/1e6).toFixed(0)} />
                <Tooltip content={<ChartTip money />} />
                <Bar dataKey="value" name="Giá trị tồn" fill={C[3]} radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>
    </div>
  );
}

// ─── main component ────────────────────────────────────────────────────────
export default function InventoryReportPage() {
  const [view, setView]           = useState('list');
  const [selected, setSelected]   = useState(null);
  const [filterOpen, setFilterOpen] = useState(true);
  const [dataCache, setDataCache] = useState({});
  const [loading, setLoading]     = useState(false);
  const [loaded, setLoaded]       = useState(false);
  const [error, setError]         = useState(null);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [filters, setFilters]     = useState({});

  const cardConfig = selected ? CARD_CONFIGS[selected.id] : null;

  const fetchData = useCallback(async (endpoint) => {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`${REPORTS_URL}${endpoint}`, { headers: reportHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      setDataCache((prev) => ({ ...prev, [endpoint]: j.rows || [] }));
      setFetchedAt(new Date());
      setLoaded(true);
    } catch (e) { setError('Không lấy được dữ liệu: ' + e.message); }
    finally { setLoading(false); }
  }, []);

  const openReport = (card) => {
    setSelected(card);
    setFilters({});
    setError(null);
    const cfg = CARD_CONFIGS[card.id];
    setLoaded(cfg ? !!dataCache[cfg.endpoint] : false);
    setView('detail');
  };

  const handleLoad    = () => cardConfig && fetchData(cardConfig.endpoint);
  const handleRefresh = () => {
    if (!cardConfig) return;
    setDataCache((p) => { const n = { ...p }; delete n[cardConfig.endpoint]; return n; });
    setLoaded(false);
    fetchData(cardConfig.endpoint);
  };

  useEffect(() => {
    if (selected && !DASHBOARD_IDS.has(selected.id) && !loaded && !loading) {
      const cfg = CARD_CONFIGS[selected.id];
      if (cfg) fetchData(cfg.endpoint);
    }
  }, [selected, loaded, loading, fetchData]);

  const rawData    = cardConfig ? (dataCache[cardConfig.endpoint] || []) : [];
  const baseData   = useMemo(() => cardConfig?.preFilter ? rawData.filter(cardConfig.preFilter) : rawData, [rawData, cardConfig]);
  const filteredData = useMemo(() => {
    if (!cardConfig) return [];
    return baseData.filter((row) => {
      for (const { key } of cardConfig.slicers) {
        const sel = filters[key];
        if (sel?.length > 0 && !sel.includes(row[key])) return false;
      }
      return true;
    });
  }, [baseData, cardConfig, filters]);

  const slicerOpts = useMemo(() => {
    if (!cardConfig) return {};
    const result = {};
    for (const { key } of cardConfig.slicers) {
      const vals = [...new Set(baseData.map((r) => r[key]).filter((v) => v != null))]
        .sort((a, b) => String(a).localeCompare(String(b), 'vi'));
      result[key] = vals.map((v) => ({ label: String(v), value: v }));
    }
    return result;
  }, [baseData, cardConfig]);

  const activeFiltersCount = Object.values(filters).filter((v) => v?.length > 0).length;
  const isDashboard = selected && DASHBOARD_IDS.has(selected.id);

  /* ── list view ─────────────────────────────────────────────────────────── */
  if (view === 'list') {
    return (
      <div style={{ padding: '24px 32px' }}>
        <div style={{ marginBottom: 24 }}>
          <Title level={3} style={{ margin: 0 }}>Báo cáo Tồn kho</Title>
          <Text type="secondary">Chọn báo cáo để xem chi tiết</Text>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 20 }}>
          {REPORT_CARDS.filter(canViewCard).map((card) => (
            <div key={card.id} onClick={() => openReport(card)}
              style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 12,
                padding: '24px 20px', cursor: 'pointer', transition: 'all 0.2s',
                boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = '0 8px 24px rgba(0,0,0,0.12)';
                e.currentTarget.style.borderColor = card.color;
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
                e.currentTarget.style.borderColor = '#f0f0f0';
                e.currentTarget.style.transform = 'translateY(0)';
              }}>
              <div style={{ color: card.color, marginBottom: 12 }}>{card.icon}</div>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6, lineHeight: 1.4 }}>{card.title}</div>
              <Tag color={card.color} style={{ marginBottom: 10, fontSize: 11 }}>{card.tag}</Tag>
              <div style={{ color: '#666', fontSize: 12, lineHeight: 1.6 }}>{card.desc}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* ── detail view ───────────────────────────────────────────────────────── */
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 56px)' }}>
      {/* header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 20px',
        borderBottom: '1px solid #f0f0f0', background: '#fff', flexShrink: 0 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => setView('list')} size="small">Danh sách BC</Button>
        <Divider type="vertical" />
        <div style={{ color: selected?.color, fontSize: 16 }}>{selected?.icon}</div>
        <Title level={5} style={{ margin: 0, flex: 1 }}>{selected?.title}</Title>
        {loaded && !isDashboard && (
          <>
            <Text type="secondary" style={{ fontSize: 11 }}>
              {filteredData.length.toLocaleString('vi-VN')} / {baseData.length.toLocaleString('vi-VN')} dòng
              {fetchedAt && ` · ${fetchedAt.toLocaleTimeString('vi-VN')}`}
            </Text>
            <Button icon={<ReloadOutlined />} size="small" onClick={handleRefresh} loading={loading}>Làm mới</Button>
          </>
        )}
        {!isDashboard && (
          <Button icon={<FilterOutlined />} size="small"
            onClick={() => setFilterOpen((p) => !p)}
            type={filterOpen ? 'primary' : 'default'}>
            Bộ lọc{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
          </Button>
        )}
      </div>

      {/* body */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* filter panel (data cards only) */}
        {!isDashboard && filterOpen && (
          <div style={{ width: 220, flexShrink: 0, borderRight: '1px solid #f0f0f0',
            padding: '16px 14px', overflowY: 'auto', background: '#fafafa' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text strong style={{ fontSize: 12 }}>BỘ LỌC</Text>
              {activeFiltersCount > 0 && (
                <Button size="small" type="link" style={{ padding: 0, fontSize: 11 }} onClick={() => setFilters({})}>
                  Xóa tất cả
                </Button>
              )}
            </div>
            {!loaded ? (
              loading
                ? <Spin size="small" tip="Đang tải..." />
                : <Text type="secondary" style={{ fontSize: 12 }}>Chờ dữ liệu tải xong...</Text>
            ) : cardConfig?.slicers.map(({ key, label }) => (
              <div key={key} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#555', marginBottom: 4 }}>
                  {label}
                  {filters[key]?.length > 0 && <Badge count={filters[key].length} style={{ marginLeft: 6, fontSize: 10 }} />}
                </div>
                <Select mode="multiple" allowClear size="small" placeholder="Tất cả"
                  style={{ width: '100%' }} options={slicerOpts[key] || []}
                  value={filters[key] || []} maxTagCount={1} showSearch
                  onChange={(val) => setFilters((prev) => ({ ...prev, [key]: val }))}
                  filterOption={(q, o) => (o?.label || '').toLowerCase().includes(q.toLowerCase())} />
              </div>
            ))}
          </div>
        )}

        {/* data area */}
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {error && !isDashboard && (
            <Alert type="error" message={error}
              action={<Button size="small" onClick={handleLoad}>Thử lại</Button>}
              style={{ margin: '12px 20px 0' }} showIcon />
          )}

          {isDashboard ? (
            <TonkhoDashboard />
          ) : !loaded ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 12 }}>
              {loading ? <Spin tip="Đang tải dữ liệu..." /> : (
                <>
                  <AppstoreOutlined style={{ fontSize: 40, color: '#bbb' }} />
                  <Text type="secondary">Nhấn để tải dữ liệu báo cáo</Text>
                  <Button type="primary" onClick={handleLoad} loading={loading}>Tải báo cáo</Button>
                </>
              )}
            </div>
          ) : (
            <div style={{ padding: '16px 20px', flex: 1, overflow: 'hidden' }}>
              <Table dataSource={filteredData} columns={cardConfig?.columns || []}
                rowKey={(_, i) => i} size="small"
                scroll={{ x: 'max-content', y: 'calc(100vh - 290px)' }}
                pagination={{ pageSize: 100, showSizeChanger: true,
                  pageSizeOptions: [50, 100, 200],
                  showTotal: (t) => `Tổng ${t.toLocaleString('vi-VN')} dòng` }}
                loading={loading} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
