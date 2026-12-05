import { reportHeaders } from '../../../api/reportsClient';
import { useState, useCallback, useMemo, useEffect } from 'react';
import { hasPermission, isHeadOffice } from '../../../utils/auth';
import { Button, Input, Select, Typography, Tag, Spin, Alert, Table } from 'antd';
import {
  ArrowLeftOutlined, ReloadOutlined, FilterOutlined,
  FileExcelOutlined, SearchOutlined,
  BarChartOutlined, ShopOutlined, TeamOutlined,
  UserOutlined, InboxOutlined, AppstoreOutlined, TableOutlined,
} from '@ant-design/icons';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

const { Text } = Typography;
const REPORTS_URL = import.meta.env.VITE_REPORTS_API_URL || 'http://localhost:8005';

const fmtDate = v => (!v ? '' : String(v).slice(0, 10));
const fmtNum  = v => (v == null || v === '' ? '' : Number(v).toLocaleString('vi-VN'));
const fmtCur  = v => (v == null || v === '' ? '' : Number(v).toLocaleString('vi-VN', { maximumFractionDigits: 0 }));
const fmtPct  = v => (v == null || v === '' ? '' : `${v}%`);

const DASHBOARD_IDS = new Set(['dashboard', 'dashboard_npp', 'dashboard_giam_sat']);

// Column + slicer definitions from BC_BANHANG_FULL.pbit tableEx/slicer visuals
const CARD_CONFIGS = {
  chi_tiet_bh: {
    columns: [
      { dataIndex: 'so_order_number', title: 'Số HĐ', width: 130, ellipsis: true },
      { dataIndex: 'so_order_date', title: 'Ngày tạo ĐH', width: 110, render: fmtDate },
      { dataIndex: 'sos_order_type_vn', title: 'Loại ĐH', width: 100, ellipsis: true },
      { dataIndex: 'so_order_status_vn', title: 'Trạng thái', width: 120, ellipsis: true },
      { dataIndex: 'branch_name', title: 'NPP', width: 160, ellipsis: true },
      { dataIndex: 'region_name', title: 'Vùng', width: 100, ellipsis: true },
      { dataIndex: 'selling_zone_name', title: 'Zone', width: 100, ellipsis: true },
      { dataIndex: 'route_code', title: 'Mã tuyến', width: 90, ellipsis: true },
      { dataIndex: 'salesperson_name', title: 'NVBH', width: 140, ellipsis: true },
      { dataIndex: 'customer_code', title: 'Mã KH', width: 100, ellipsis: true },
      { dataIndex: 'customer_name', title: 'Tên KH', width: 180, ellipsis: true },
      { dataIndex: 'product_code', title: 'Mã SP', width: 100, ellipsis: true },
      { dataIndex: 'product_name', title: 'Tên SP', width: 200, ellipsis: true },
      { dataIndex: 'product_uom_code', title: 'ĐVT', width: 65, ellipsis: true },
      { dataIndex: 'quantity', title: 'Số lượng', width: 90, align: 'right', render: fmtNum },
      { dataIndex: 'unit_price', title: 'Đơn giá', width: 110, align: 'right', render: fmtCur },
      { dataIndex: 'line_amount_before_discount', title: 'Tiền trước CK', width: 135, align: 'right', render: fmtCur },
      { dataIndex: 'discount_amount', title: 'Chiết khấu', width: 110, align: 'right', render: fmtCur },
      { dataIndex: 'line_amount', title: 'Tiền hàng', width: 115, align: 'right', render: fmtCur },
      { dataIndex: 'tax_rate', title: 'Thuế %', width: 75, align: 'right', render: fmtPct },
      { dataIndex: 'tax_amount', title: 'Tiền thuế', width: 110, align: 'right', render: fmtCur },
      { dataIndex: 'line_amount_after_tax', title: 'Thành tiền', width: 120, align: 'right', render: fmtCur },
      { dataIndex: 'so_link_number', title: 'Số liên kết', width: 120, ellipsis: true },
    ],
    slicers: [
      { key: 'salesperson_name', label: 'Nhân viên BH' },
      { key: 'branch_name', label: 'NPP' },
      { key: 'so_order_status_vn', label: 'Trạng thái' },
      { key: 'so_order_year', label: 'Năm' },
      { key: 'so_order_month', label: 'Tháng' },
      { key: 'customer_name', label: 'Khách hàng' },
      { key: 'product_name', label: 'Sản phẩm' },
      { key: 'sos_order_type_vn', label: 'Loại ĐH' },
    ],
  },
  ds_theo_kh: {
    columns: [
      { dataIndex: 'so_order_number', title: 'Số HĐ', width: 130, ellipsis: true },
      { dataIndex: 'so_order_date', title: 'Ngày tạo ĐH', width: 110, render: fmtDate },
      { dataIndex: 'customer_code', title: 'Mã KH', width: 100, ellipsis: true },
      { dataIndex: 'customer_name', title: 'Tên KH', width: 180, ellipsis: true },
      { dataIndex: 'customer_channel_name', title: 'Kênh', width: 120, ellipsis: true },
      { dataIndex: 'customer_province', title: 'Tỉnh/TP', width: 120, ellipsis: true },
      { dataIndex: 'customer_district', title: 'Quận/Huyện', width: 120, ellipsis: true },
      { dataIndex: 'customer_ward', title: 'Phường/Xã', width: 120, ellipsis: true },
      { dataIndex: 'branch_name', title: 'NPP phụ trách', width: 160, ellipsis: true },
      { dataIndex: 'region_name', title: 'Vùng', width: 100, ellipsis: true },
      { dataIndex: 'selling_zone_name', title: 'Zone', width: 100, ellipsis: true },
      { dataIndex: 'route_code', title: 'Mã tuyến', width: 90, ellipsis: true },
      { dataIndex: 'salesperson_name', title: 'NVBH phụ trách', width: 155, ellipsis: true },
      { dataIndex: 'supervisor_name', title: 'Giám sát', width: 140, ellipsis: true },
      { dataIndex: 'quantity', title: 'Tổng SL', width: 90, align: 'right', render: fmtNum },
      { dataIndex: 'line_amount_before_discount', title: 'Tiền trước CK', width: 135, align: 'right', render: fmtCur },
      { dataIndex: 'discount_amount', title: 'Chiết khấu', width: 110, align: 'right', render: fmtCur },
      { dataIndex: 'line_amount_after_tax', title: 'Doanh thu (sau thuế)', width: 170, align: 'right', render: fmtCur },
    ],
    slicers: [
      { key: 'customer_province', label: 'Tỉnh/TP' },
      { key: 'salesperson_name', label: 'Nhân viên BH' },
      { key: 'supervisor_name', label: 'Giám sát' },
      { key: 'so_order_year', label: 'Năm' },
      { key: 'branch_name', label: 'NPP' },
      { key: 'customer_channel_name', label: 'Kênh KH' },
      { key: 'so_order_month', label: 'Tháng' },
    ],
  },
  chi_tiet_don: {
    columns: [
      { dataIndex: 'so_order_number', title: 'Số HĐ', width: 130, ellipsis: true },
      { dataIndex: 'so_order_date', title: 'Ngày tạo ĐH', width: 110, render: fmtDate },
      { dataIndex: 'sos_order_type_vn', title: 'Loại ĐH', width: 100, ellipsis: true },
      { dataIndex: 'so_order_status_vn', title: 'Trạng thái', width: 120, ellipsis: true },
      { dataIndex: 'branch_name', title: 'NPP', width: 160, ellipsis: true },
      { dataIndex: 'region_name', title: 'Vùng', width: 100, ellipsis: true },
      { dataIndex: 'selling_zone_name', title: 'Zone', width: 100, ellipsis: true },
      { dataIndex: 'route_code', title: 'Mã tuyến', width: 90, ellipsis: true },
      { dataIndex: 'salesperson_name', title: 'NVBH', width: 140, ellipsis: true },
      { dataIndex: 'customer_code', title: 'Mã KH', width: 100, ellipsis: true },
      { dataIndex: 'customer_name', title: 'Tên KH', width: 180, ellipsis: true },
      { dataIndex: 'product_code', title: 'Mã SP', width: 100, ellipsis: true },
      { dataIndex: 'product_name', title: 'Tên SP', width: 200, ellipsis: true },
      { dataIndex: 'product_uom_code', title: 'ĐVT', width: 65, ellipsis: true },
      { dataIndex: 'quantity', title: 'Số lượng', width: 90, align: 'right', render: fmtNum },
      { dataIndex: 'unit_price', title: 'Đơn giá', width: 110, align: 'right', render: fmtCur },
      { dataIndex: 'line_amount_before_discount', title: 'Tiền trước CK', width: 135, align: 'right', render: fmtCur },
      { dataIndex: 'discount_amount', title: 'Chiết khấu', width: 110, align: 'right', render: fmtCur },
      { dataIndex: 'line_amount', title: 'Tiền hàng', width: 115, align: 'right', render: fmtCur },
      { dataIndex: 'tax_rate', title: 'Thuế %', width: 75, align: 'right', render: fmtPct },
      { dataIndex: 'tax_amount', title: 'Tiền thuế', width: 110, align: 'right', render: fmtCur },
      { dataIndex: 'line_amount_after_tax', title: 'Thành tiền', width: 120, align: 'right', render: fmtCur },
      { dataIndex: 'so_link_number', title: 'Số liên kết', width: 120, ellipsis: true },
    ],
    slicers: [
      { key: 'so_order_year', label: 'Năm' },
      { key: 'so_order_status_vn', label: 'Trạng thái' },
      { key: 'salesperson_name', label: 'Nhân viên BH' },
      { key: 'sos_order_type_vn', label: 'Loại ĐH' },
      { key: 'so_order_month', label: 'Tháng' },
      { key: 'customer_name', label: 'Khách hàng' },
      { key: 'branch_name', label: 'NPP' },
    ],
  },
  theo_doi_sl: {
    columns: [
      { dataIndex: 'branch_name', title: 'NPP', width: 160, ellipsis: true },
      { dataIndex: 'region_name', title: 'Vùng', width: 100, ellipsis: true },
      { dataIndex: 'selling_zone_name', title: 'Zone', width: 100, ellipsis: true },
      { dataIndex: 'route_code', title: 'Mã tuyến', width: 90, ellipsis: true },
      { dataIndex: 'product_code', title: 'Mã SP', width: 100, ellipsis: true },
      { dataIndex: 'product_name', title: 'Tên SP', width: 200, ellipsis: true },
      { dataIndex: 'parent_category_name', title: 'Ngành hàng', width: 130, ellipsis: true },
      { dataIndex: 'category_name', title: 'Danh mục', width: 130, ellipsis: true },
      { dataIndex: 'product_uom_code', title: 'ĐVT', width: 65, ellipsis: true },
      { dataIndex: 'quantity', title: 'Sản lượng', width: 100, align: 'right', render: fmtNum },
      { dataIndex: 'line_amount_after_tax', title: 'Doanh thu', width: 120, align: 'right', render: fmtCur },
    ],
    slicers: [
      { key: 'product_name', label: 'Sản phẩm' },
      { key: 'branch_name', label: 'NPP' },
      { key: 'category_name', label: 'Danh mục SP' },
      { key: 'parent_category_name', label: 'Ngành hàng' },
      { key: 'so_order_year', label: 'Năm' },
      { key: 'so_order_month', label: 'Tháng' },
    ],
  },
  sl_theo_npp: {
    columns: [
      { dataIndex: 'branch_code', title: 'Mã NPP', width: 100, ellipsis: true },
      { dataIndex: 'branch_name', title: 'Tên NPP', width: 160, ellipsis: true },
      { dataIndex: 'region_name', title: 'Vùng', width: 100, ellipsis: true },
      { dataIndex: 'selling_zone_name', title: 'Zone', width: 100, ellipsis: true },
      { dataIndex: 'route_code', title: 'Mã tuyến', width: 90, ellipsis: true },
      { dataIndex: 'product_code', title: 'Mã SP', width: 100, ellipsis: true },
      { dataIndex: 'product_name', title: 'Sản phẩm', width: 200, ellipsis: true },
      { dataIndex: 'category_name', title: 'Danh mục', width: 130, ellipsis: true },
      { dataIndex: 'product_uom_code', title: 'ĐVT', width: 65, ellipsis: true },
      { dataIndex: 'quantity', title: 'Sản lượng', width: 100, align: 'right', render: fmtNum },
      { dataIndex: 'line_amount_after_tax', title: 'Doanh thu', width: 120, align: 'right', render: fmtCur },
    ],
    slicers: [
      { key: 'region_name', label: 'Vùng' },
      { key: 'selling_zone_name', label: 'Zone' },
      { key: 'category_name', label: 'Danh mục' },
      { key: 'branch_name', label: 'NPP' },
      { key: 'so_order_month', label: 'Tháng' },
      { key: 'so_order_year', label: 'Năm' },
      { key: 'product_name', label: 'Sản phẩm' },
      { key: 'parent_category_name', label: 'Ngành hàng' },
    ],
  },
  sl_theo_nv: {
    columns: [
      { dataIndex: 'salesperson_code', title: 'Mã NV', width: 90, ellipsis: true },
      { dataIndex: 'salesperson_name', title: 'Tên NV', width: 140, ellipsis: true },
      { dataIndex: 'supervisor_name', title: 'Giám sát', width: 140, ellipsis: true },
      { dataIndex: 'branch_name', title: 'NPP', width: 160, ellipsis: true },
      { dataIndex: 'region_name', title: 'Vùng', width: 100, ellipsis: true },
      { dataIndex: 'selling_zone_name', title: 'Zone', width: 100, ellipsis: true },
      { dataIndex: 'route_code', title: 'Mã tuyến', width: 90, ellipsis: true },
      { dataIndex: 'route_name', title: 'Tuyến BH', width: 140, ellipsis: true },
      { dataIndex: 'customer_code', title: 'Mã KH', width: 100, ellipsis: true },
      { dataIndex: 'customer_name', title: 'Khách hàng', width: 180, ellipsis: true },
      { dataIndex: 'product_name', title: 'Sản phẩm', width: 200, ellipsis: true },
      { dataIndex: 'product_uom_code', title: 'ĐVT', width: 65, ellipsis: true },
      { dataIndex: 'quantity', title: 'Sản lượng', width: 100, align: 'right', render: fmtNum },
      { dataIndex: 'line_amount_after_tax', title: 'Doanh thu', width: 120, align: 'right', render: fmtCur },
    ],
    slicers: [
      { key: 'branch_name', label: 'NPP' },
      { key: 'route_name', label: 'Tuyến BH' },
      { key: 'supervisor_name', label: 'Giám sát' },
      { key: 'so_order_month', label: 'Tháng' },
      { key: 'so_order_year', label: 'Năm' },
      { key: 'salesperson_name', label: 'Nhân viên BH' },
      { key: 'region_name', label: 'Vùng' },
    ],
  },
  sl_theo_kh: {
    columns: [
      { dataIndex: 'customer_code', title: 'Mã KH', width: 100, ellipsis: true },
      { dataIndex: 'customer_name', title: 'Tên KH', width: 180, ellipsis: true },
      { dataIndex: 'customer_province', title: 'Tỉnh/TP', width: 120, ellipsis: true },
      { dataIndex: 'customer_district', title: 'Quận/Huyện', width: 120, ellipsis: true },
      { dataIndex: 'customer_ward', title: 'Phường/Xã', width: 120, ellipsis: true },
      { dataIndex: 'customer_channel_name', title: 'Kênh', width: 120, ellipsis: true },
      { dataIndex: 'branch_name', title: 'NPP', width: 160, ellipsis: true },
      { dataIndex: 'region_name', title: 'Vùng', width: 100, ellipsis: true },
      { dataIndex: 'selling_zone_name', title: 'Zone', width: 100, ellipsis: true },
      { dataIndex: 'route_code', title: 'Mã tuyến', width: 90, ellipsis: true },
      { dataIndex: 'salesperson_name', title: 'NVBH', width: 140, ellipsis: true },
      { dataIndex: 'product_name', title: 'Sản phẩm', width: 200, ellipsis: true },
      { dataIndex: 'product_uom_code', title: 'ĐVT', width: 65, ellipsis: true },
      { dataIndex: 'quantity', title: 'Sản lượng', width: 100, align: 'right', render: fmtNum },
      { dataIndex: 'line_amount_after_tax', title: 'Doanh thu', width: 120, align: 'right', render: fmtCur },
    ],
    slicers: [
      { key: 'so_order_year', label: 'Năm' },
      { key: 'branch_name', label: 'NPP' },
      { key: 'so_order_month', label: 'Tháng' },
      { key: 'customer_name', label: 'Khách hàng' },
      { key: 'customer_channel_name', label: 'Kênh KH' },
      { key: 'customer_province', label: 'Tỉnh/TP' },
    ],
  },
};

// 10 cards matching tabs in BC_BANHANG_FULL.pbit
const REPORT_CARDS = [
  { id: 'dashboard',          perm: 'report_sales:dashboard',          title: 'DASHBOARD',                      tag: 'Dashboard', icon: 'bar',
    desc: 'Tổng quan doanh số bán hàng: biểu đồ doanh số, sản lượng, trạng thái đơn hàng theo tháng' },
  { id: 'dashboard_npp',      perm: 'report_sales:dashboard_npp',      title: 'DASHBOARD NPP',                  tag: 'Dashboard', icon: 'shop',
    desc: 'Tổng quan doanh số và sản lượng theo chi nhánh NPP, so sánh theo thời gian' },
  { id: 'dashboard_giam_sat', perm: 'report_sales:dashboard_giam_sat', title: 'DASHBOARD GIÁM SÁT',             tag: 'Dashboard', icon: 'appstore',
    desc: 'Dashboard giám sát hiệu suất bán hàng theo kênh phân phối và nhân viên' },
  { id: 'chi_tiet_bh',        perm: 'report_sales:chi_tiet_bh',        title: '5.1.1 CHI TIẾT BÁN HÀNG',       tag: 'Chi tiết', icon: 'table',
    desc: 'Bảng chi tiết toàn bộ dòng bán hàng: sản phẩm, NPP, NVBH, số lượng, doanh số' },
  { id: 'ds_theo_kh',         perm: 'report_sales:ds_theo_kh',         title: '5.1.2 DOANH SỐ THEO KHÁCH HÀNG', tag: 'Chi tiết', icon: 'user',
    desc: 'Doanh số bán hàng phân tích theo từng khách hàng: địa chỉ, kênh, NPP phụ trách' },
  { id: 'chi_tiet_don',       perm: 'report_sales:chi_tiet_don',       title: '5.1.3 CHI TIẾT ĐƠN HÀNG',       tag: 'Chi tiết', icon: 'inbox',
    desc: 'Chi tiết từng đơn hàng: trạng thái, sản phẩm, số lượng và doanh số' },
  { id: 'theo_doi_sl',        perm: 'report_sales:theo_doi_sl',        title: '5.1.5 THEO DÕI SẢN LƯỢNG BH',   tag: 'Sản lượng', icon: 'bar',
    desc: 'Theo dõi sản lượng bán hàng tổng hợp theo NPP, tuyến, danh mục sản phẩm' },
  { id: 'sl_theo_npp',        perm: 'report_sales:sl_theo_npp',        title: '5.1.5 SẢN LƯỢNG THEO NPP',      tag: 'Sản lượng', icon: 'shop',
    desc: 'Sản lượng bán hàng phân tích theo từng chi nhánh NPP, vùng và danh mục' },
  { id: 'sl_theo_nv',         perm: 'report_sales:sl_theo_nv',         title: '5.1.5 SẢN LƯỢNG THEO NV',       tag: 'Sản lượng', icon: 'team',
    desc: 'Sản lượng bán hàng phân tích theo từng nhân viên bán hàng và tuyến' },
  { id: 'sl_theo_kh',         perm: 'report_sales:sl_theo_kh',         title: '5.1.5 SẢN LƯỢNG THEO KH',       tag: 'Sản lượng', icon: 'user',
    desc: 'Sản lượng bán hàng phân tích theo từng khách hàng, kênh và địa bàn' },
];

// ADMIN thấy tất cả; user thường chỉ thấy các card được cấp quyền
const isAdmin = () => isHeadOffice();
const canViewCard = (card) => isAdmin() || hasPermission(card.perm);

const TABS = ['Tất cả', 'Dashboard', 'Chi tiết', 'Sản lượng'];

function ReportIcon({ type, size = 22, color = '#1a3877' }) {
  const s = { fontSize: size, color };
  if (type === 'bar') return <BarChartOutlined style={s} />;
  if (type === 'shop') return <ShopOutlined style={s} />;
  if (type === 'team') return <TeamOutlined style={s} />;
  if (type === 'user') return <UserOutlined style={s} />;
  if (type === 'inbox') return <InboxOutlined style={s} />;
  if (type === 'table') return <TableOutlined style={s} />;
  return <AppstoreOutlined style={s} />;
}

function ReportCard({ card, onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        border: `1px solid ${hovered ? '#1a3877' : '#e8e8e8'}`,
        borderRadius: 8, padding: 20, cursor: 'pointer', background: '#fff',
        transition: 'all 0.15s',
        boxShadow: hovered ? '0 4px 16px rgba(26,56,119,0.12)' : 'none',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
        <div style={{
          width: 44, height: 44, borderRadius: 10,
          background: hovered ? '#1a3877' : '#e8f0fe',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, transition: 'background 0.15s',
        }}>
          <ReportIcon type={card.icon} size={22} color={hovered ? '#fff' : '#1a3877'} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ marginBottom: 6 }}>
            <Tag style={{ fontSize: 10, background: '#e8f0fe', color: '#1a3877', border: 'none' }}>
              {card.tag}
            </Tag>
          </div>
          <div style={{ fontWeight: 700, fontSize: 13, lineHeight: 1.3, marginBottom: 6, color: '#222' }}>
            {card.title}
          </div>
          <div style={{ fontSize: 12, color: '#777', lineHeight: 1.5 }}>
            {card.desc}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── helpers ───────────────────────────────────────────────────────────────
const C_DASH = ['#1a3877','#1677ff','#52c41a','#fa8c16','#13c2c2','#722ed1','#eb2f96'];

function groupSumBH(data, keyFn, valFn) {
  const map = {};
  for (const r of data) {
    const k = keyFn(r);
    if (k == null || k === '') continue;
    map[k] = (map[k] || 0) + (Number(valFn(r)) || 0);
  }
  return Object.entries(map).map(([name, value]) => ({ name, value }));
}

function ChartCardBH({ title, children, flex }) {
  return (
    <div style={{ flex: flex || 1, minWidth: 0, background: '#fff', borderRadius: 8,
      border: '1px solid #e8e8e8', padding: '12px 14px' }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#1a3877', marginBottom: 10,
        textTransform: 'uppercase', letterSpacing: '0.5px' }}>{title}</div>
      {children}
    </div>
  );
}

function ChipTip({ active, payload, label, money }) {
  if (!active || !payload?.length) return null;
  const fmt = (v) => money
    ? (Number(v) / 1e6).toFixed(1) + ' tr'
    : Number(v).toLocaleString('vi-VN');
  return (
    <div style={{ background: '#fff', border: '1px solid #eee', borderRadius: 6,
      padding: '6px 10px', fontSize: 12 }}>
      {label && <div style={{ fontWeight: 700, marginBottom: 3 }}>{label}</div>}
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.stroke || p.fill }}>
          {p.name}: <b>{fmt(p.value)}</b>
        </div>
      ))}
    </div>
  );
}

function SlicerBH({ label, options, value, onChange }) {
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

function SalesDashboardPanel() {
  const [rawData, setRawData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const [slicers, setSlicers] = useState({ year:[], month:[], branch:[], supervisor:[], type:[], status:[] });

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`${REPORTS_URL}/reports/sellout`, { headers: reportHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      setRawData(j.rows || []);
    } catch (e) { setError('Không lấy được dữ liệu: ' + e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const setSlicer = (key) => (val) => setSlicers((s) => ({ ...s, [key]: val }));

  const opts = useMemo(() => ({
    year:       [...new Set(rawData.map(r=>r.so_order_year).filter(Boolean))].sort((a,b)=>a-b).map(v=>({label:String(v),value:v})),
    month:      [...new Set(rawData.map(r=>r.so_order_month).filter(Boolean))].sort((a,b)=>a-b).map(v=>({label:`Tháng ${v}`,value:v})),
    branch:     [...new Set(rawData.map(r=>r.branch_name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map(v=>({label:v,value:v})),
    supervisor: [...new Set(rawData.map(r=>r.supervisor_name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map(v=>({label:v,value:v})),
    type:       [...new Set(rawData.map(r=>r.sos_order_type_vn).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map(v=>({label:v,value:v})),
    status:     [...new Set(rawData.map(r=>r.so_order_status_vn).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map(v=>({label:v,value:v})),
  }), [rawData]);

  const data = useMemo(() => rawData.filter(r => {
    if (slicers.year.length       && !slicers.year.includes(r.so_order_year))       return false;
    if (slicers.month.length      && !slicers.month.includes(r.so_order_month))     return false;
    if (slicers.branch.length     && !slicers.branch.includes(r.branch_name))       return false;
    if (slicers.supervisor.length && !slicers.supervisor.includes(r.supervisor_name)) return false;
    if (slicers.type.length       && !slicers.type.includes(r.sos_order_type_vn))   return false;
    if (slicers.status.length     && !slicers.status.includes(r.so_order_status_vn)) return false;
    return true;
  }), [rawData, slicers]);

  // KPIs
  const kpi = useMemo(() => ({
    ds:   data.reduce((s, r) => s + (Number(r.line_amount_after_tax) || 0), 0),
    sl:   data.reduce((s, r) => s + (Number(r.quantity) || 0), 0),
    don:  new Set(data.map(r => r.so_order_number)).size,
  }), [data]);

  // Line chart: by month×branch
  const byMonthBranch = useMemo(() => {
    const map = {};
    const branches = new Set();
    for (const r of data) {
      if (!r.so_order_year || !r.so_order_month) continue;
      const key = `${String(r.so_order_month).padStart(2,'0')}/${r.so_order_year}`;
      const br  = r.branch_name || '(Không rõ)';
      if (!map[key]) map[key] = { month: key };
      map[key][br] = (map[key][br] || 0) + (Number(r.line_amount_after_tax) || 0);
      branches.add(br);
    }
    const rows = Object.values(map).sort((a,b) => {
      const [ma,ya] = a.month.split('/'), [mb,yb] = b.month.split('/');
      return (ya-yb)||(ma-mb);
    });
    return { rows, branches: [...branches].sort((a,b)=>a.localeCompare(b,'vi')) };
  }, [data]);

  const byBranch   = useMemo(() => groupSumBH(data, r=>r.branch_name, r=>r.line_amount_after_tax).sort((a,b)=>b.value-a.value), [data]);
  const byProduct  = useMemo(() => groupSumBH(data, r=>r.product_name, r=>r.line_amount_after_tax).sort((a,b)=>b.value-a.value).slice(0,10), [data]);
  const byChannel  = useMemo(() => groupSumBH(data, r=>r.customer_channel_name, r=>r.line_amount_after_tax), [data]);
  const byStage    = useMemo(() => {
    const map = {};
    for (const r of data) {
      const k = r.order_stage || '(Không rõ)';
      if (!map[k]) map[k] = new Set();
      if (r.so_order_number) map[k].add(r.so_order_number);
    }
    return Object.entries(map).map(([name, s]) => ({ name, value: s.size })).sort((a,b)=>b.value-a.value);
  }, [data]);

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
      <div style={{ width: 210, flexShrink: 0, borderRight: '1px solid #e8e8e8',
        padding: '14px 12px', overflowY: 'auto', background: '#fafafa' }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: '#1a3877', marginBottom: 12,
          letterSpacing: 1, textTransform: 'uppercase' }}>Bộ lọc</div>
        <SlicerBH label="Năm"       options={opts.year}       value={slicers.year}       onChange={setSlicer('year')} />
        <SlicerBH label="Tháng"     options={opts.month}      value={slicers.month}      onChange={setSlicer('month')} />
        <SlicerBH label="NPP"       options={opts.branch}     value={slicers.branch}     onChange={setSlicer('branch')} />
        <SlicerBH label="Giám sát"  options={opts.supervisor} value={slicers.supervisor} onChange={setSlicer('supervisor')} />
        <SlicerBH label="Loại ĐH"   options={opts.type}       value={slicers.type}       onChange={setSlicer('type')} />
        <SlicerBH label="Trạng thái" options={opts.status}    value={slicers.status}     onChange={setSlicer('status')} />
        {Object.values(slicers).some(v=>v.length>0) && (
          <Button size="small" type="link" style={{ padding:0, fontSize:11 }}
            onClick={() => setSlicers({year:[],month:[],branch:[],supervisor:[],type:[],status:[]})}>
            Xóa bộ lọc
          </Button>
        )}
      </div>

      {/* Chart area */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 16, background: '#f5f7fa' }}>
        <div style={{ fontWeight: 800, fontSize: 15, color: '#1a3877', marginBottom: 12,
          letterSpacing: 0.5, textTransform: 'uppercase' }}>
          Dashboard Bán hàng
        </div>

        {/* KPI row */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          {[
            { label: 'Tổng Doanh Số', value: (kpi.ds/1e6).toFixed(1) + ' tr', sub: 'VNĐ (sau thuế)', color: '#1a3877' },
            { label: 'Tổng Sản Lượng', value: Number(kpi.sl).toLocaleString('vi-VN'), sub: 'đơn vị', color: '#52c41a' },
            { label: 'Tổng Đơn Hàng', value: Number(kpi.don).toLocaleString('vi-VN'), sub: 'đơn', color: '#fa8c16' },
          ].map(k => (
            <div key={k.label} style={{ flex: 1, minWidth: 150, background: '#fff', borderRadius: 8,
              border: '1px solid #e8e8e8', padding: '12px 14px' }}>
              <div style={{ fontSize: 10, color: '#888', fontWeight: 700, textTransform: 'uppercase',
                letterSpacing: '0.5px', marginBottom: 2 }}>{k.label}</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: k.color }}>{k.value}</div>
              <div style={{ fontSize: 10, color: '#bbb' }}>{k.sub}</div>
            </div>
          ))}
        </div>

        {/* Row 1: Line chart (DS theo tháng by NPP) | Column chart (DS theo NPP) */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
          <ChartCardBH title="Doanh số theo tháng — phân theo NPP (triệu đồng)" flex={3}>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={byMonthBranch.rows} margin={{ left: 0, right: 20, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={v => (v/1e6).toFixed(0)} width={50} />
                <Tooltip content={<ChipTip money />} />
                <Legend iconSize={10} wrapperStyle={{ fontSize: 10 }} />
                {byMonthBranch.branches.map((br, i) => (
                  <Line key={br} type="monotone" dataKey={br} stroke={C_DASH[i % C_DASH.length]}
                    strokeWidth={2} dot={{ r: 3 }} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </ChartCardBH>
          <ChartCardBH title="Doanh số theo NPP (triệu đồng)" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byBranch} margin={{ left: 0, right: 10, bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 9 }} angle={-30} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={v => (v/1e6).toFixed(0)} />
                <Tooltip content={<ChipTip money />} />
                <Bar dataKey="value" name="Doanh thu" fill={C_DASH[0]} radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCardBH>
        </div>

        {/* Row 2: Bar (Sản phẩm/DS) | Donut (Kênh/DS) | Column (Giai đoạn/Số đơn) */}
        <div style={{ display: 'flex', gap: 10 }}>
          <ChartCardBH title="Sản phẩm — Doanh số (triệu đồng, top 10)" flex={3}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byProduct} layout="vertical" margin={{ left: 8, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={v => (v/1e6).toFixed(0)} />
                <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 10 }} />
                <Tooltip content={<ChipTip money />} />
                <Bar dataKey="value" name="Doanh thu" fill={C_DASH[2]} radius={[0,3,3,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCardBH>
          <ChartCardBH title="Kênh khách hàng — Doanh số" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={byChannel} dataKey="value" nameKey="name"
                  cx="50%" cy="50%" outerRadius={90} innerRadius={40}
                  label={({ name, percent }) => `${(percent*100).toFixed(0)}%`} labelLine={false}>
                  {byChannel.map((_, i) => <Cell key={i} fill={C_DASH[i % C_DASH.length]} />)}
                </Pie>
                <Tooltip formatter={(v, n) => [(v/1e6).toFixed(1) + ' tr', n]} />
                <Legend iconSize={10} wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCardBH>
          <ChartCardBH title="Giai đoạn đơn hàng — Số đơn" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byStage} margin={{ left: 0, right: 10, bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 9 }} angle={-30} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip content={<ChipTip />} />
                <Bar dataKey="value" name="Số đơn" fill={C_DASH[3]} radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCardBH>
        </div>
      </div>
    </div>
  );
}

function NppDashboardPanel() {
  const [rawData, setRawData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const [slicers, setSlicers] = useState({ year:[], month:[], region:[], type:[] });

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`${REPORTS_URL}/reports/sellout`, { headers: reportHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      setRawData(j.rows || []);
    } catch (e) { setError('Không lấy được dữ liệu: ' + e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  const setSlicer = (key) => (val) => setSlicers((s) => ({ ...s, [key]: val }));

  const opts = useMemo(() => ({
    year:   [...new Set(rawData.map(r=>r.so_order_year).filter(Boolean))].sort((a,b)=>a-b).map(v=>({label:String(v),value:v})),
    month:  [...new Set(rawData.map(r=>r.so_order_month).filter(Boolean))].sort((a,b)=>a-b).map(v=>({label:`Tháng ${v}`,value:v})),
    region: [...new Set(rawData.map(r=>r.region_name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map(v=>({label:v,value:v})),
    type:   [...new Set(rawData.map(r=>r.sos_order_type_vn).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map(v=>({label:v,value:v})),
  }), [rawData]);

  const data = useMemo(() => rawData.filter(r => {
    if (slicers.year.length   && !slicers.year.includes(r.so_order_year))       return false;
    if (slicers.month.length  && !slicers.month.includes(r.so_order_month))     return false;
    if (slicers.region.length && !slicers.region.includes(r.region_name))       return false;
    if (slicers.type.length   && !slicers.type.includes(r.sos_order_type_vn))   return false;
    return true;
  }), [rawData, slicers]);

  const kpi = useMemo(() => ({
    ds:   data.reduce((s,r) => s + (Number(r.line_amount_after_tax)||0), 0),
    sl:   data.reduce((s,r) => s + (Number(r.quantity)||0), 0),
    don:  new Set(data.map(r=>r.so_order_number)).size,
    npp:  new Set(data.map(r=>r.branch_name).filter(Boolean)).size,
  }), [data]);

  const byNpp = useMemo(() =>
    groupSumBH(data, r=>r.branch_name, r=>r.line_amount_after_tax).sort((a,b)=>b.value-a.value),
  [data]);

  const byNppSl = useMemo(() =>
    groupSumBH(data, r=>r.branch_name, r=>r.quantity).sort((a,b)=>b.value-a.value),
  [data]);

  const byRegion = useMemo(() =>
    groupSumBH(data, r=>r.region_name, r=>r.line_amount_after_tax).sort((a,b)=>b.value-a.value),
  [data]);

  const byMonthNpp = useMemo(() => {
    const map = {};
    const npps = new Set();
    for (const r of data) {
      if (!r.so_order_year || !r.so_order_month) continue;
      const key = `${String(r.so_order_month).padStart(2,'0')}/${r.so_order_year}`;
      const br = r.branch_name || '(Không rõ)';
      if (!map[key]) map[key] = { month: key };
      map[key][br] = (map[key][br] || 0) + (Number(r.line_amount_after_tax)||0);
      npps.add(br);
    }
    const rows = Object.values(map).sort((a,b) => {
      const [ma,ya] = a.month.split('/'), [mb,yb] = b.month.split('/');
      return (ya-yb)||(ma-mb);
    });
    return { rows, npps: [...npps].sort((a,b)=>a.localeCompare(b,'vi')) };
  }, [data]);

  if (loading) return (
    <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center' }}>
      <Spin tip="Đang tải dashboard NPP..." />
    </div>
  );
  if (error) return (
    <div style={{ padding: 24 }}>
      <Alert type="error" message={error} action={<Button size="small" onClick={load}>Thử lại</Button>} showIcon />
    </div>
  );

  return (
    <div style={{ display:'flex', flex:1, overflow:'hidden' }}>
      {/* Left slicers */}
      <div style={{ width:210, flexShrink:0, borderRight:'1px solid #e8e8e8',
        padding:'14px 12px', overflowY:'auto', background:'#fafafa' }}>
        <div style={{ fontSize:11, fontWeight:800, color:'#1a3877', marginBottom:12,
          letterSpacing:1, textTransform:'uppercase' }}>Bộ lọc</div>
        <SlicerBH label="Năm"     options={opts.year}   value={slicers.year}   onChange={setSlicer('year')} />
        <SlicerBH label="Tháng"   options={opts.month}  value={slicers.month}  onChange={setSlicer('month')} />
        <SlicerBH label="Vùng"    options={opts.region} value={slicers.region} onChange={setSlicer('region')} />
        <SlicerBH label="Loại ĐH" options={opts.type}   value={slicers.type}   onChange={setSlicer('type')} />
        {Object.values(slicers).some(v=>v.length>0) && (
          <Button size="small" type="link" style={{ padding:0, fontSize:11 }}
            onClick={() => setSlicers({ year:[], month:[], region:[], type:[] })}>
            Xóa bộ lọc
          </Button>
        )}
      </div>

      {/* Chart area */}
      <div style={{ flex:1, overflowY:'auto', padding:16, background:'#f5f7fa' }}>
        <div style={{ fontWeight:800, fontSize:15, color:'#1a3877', marginBottom:12,
          letterSpacing:0.5, textTransform:'uppercase' }}>
          Dashboard NPP — Tổng quan tất cả chi nhánh
        </div>

        {/* KPI row */}
        <div style={{ display:'flex', gap:10, marginBottom:14, flexWrap:'wrap' }}>
          {[
            { label:'Tổng Doanh Số',   value:(kpi.ds/1e6).toFixed(1)+' tr', sub:'VNĐ (sau thuế)', color:'#1a3877' },
            { label:'Tổng Sản Lượng',  value:Number(kpi.sl).toLocaleString('vi-VN'), sub:'đơn vị', color:'#52c41a' },
            { label:'Số NPP hoạt động', value:Number(kpi.npp).toLocaleString('vi-VN'), sub:'chi nhánh', color:'#13c2c2' },
            { label:'Tổng Đơn Hàng',   value:Number(kpi.don).toLocaleString('vi-VN'), sub:'đơn', color:'#fa8c16' },
          ].map(k => (
            <div key={k.label} style={{ flex:1, minWidth:140, background:'#fff', borderRadius:8,
              border:'1px solid #e8e8e8', padding:'12px 14px' }}>
              <div style={{ fontSize:10, color:'#888', fontWeight:700, textTransform:'uppercase',
                letterSpacing:'0.5px', marginBottom:2 }}>{k.label}</div>
              <div style={{ fontSize:22, fontWeight:800, color:k.color }}>{k.value}</div>
              <div style={{ fontSize:10, color:'#bbb' }}>{k.sub}</div>
            </div>
          ))}
        </div>

        {/* Row 1: DS theo NPP (bar ngang) | DS theo tháng per NPP (line) */}
        <div style={{ display:'flex', gap:10, marginBottom:10 }}>
          <ChartCardBH title="Doanh số theo NPP (triệu đồng)" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byNpp} layout="vertical" margin={{ left:8, right:20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize:10 }} tickFormatter={v=>(v/1e6).toFixed(0)} />
                <YAxis type="category" dataKey="name" width={150} tick={{ fontSize:10 }} />
                <Tooltip content={<ChipTip money />} />
                <Bar dataKey="value" name="Doanh số" fill={C_DASH[0]} radius={[0,3,3,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCardBH>
          <ChartCardBH title="Doanh số theo tháng — phân theo NPP (triệu đồng)" flex={3}>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={byMonthNpp.rows} margin={{ left:0, right:20, bottom:10 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{ fontSize:10 }} />
                <YAxis tick={{ fontSize:10 }} tickFormatter={v=>(v/1e6).toFixed(0)} width={50} />
                <Tooltip content={<ChipTip money />} />
                <Legend iconSize={10} wrapperStyle={{ fontSize:10 }} />
                {byMonthNpp.npps.map((br,i) => (
                  <Line key={br} type="monotone" dataKey={br} stroke={C_DASH[i%C_DASH.length]}
                    strokeWidth={2} dot={{ r:3 }} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </ChartCardBH>
        </div>

        {/* Row 2: SL theo NPP (bar) | Thị phần DS (donut) | DS theo Vùng (bar) */}
        <div style={{ display:'flex', gap:10 }}>
          <ChartCardBH title="Sản lượng theo NPP" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byNppSl} margin={{ left:0, right:10, bottom:40 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize:9 }} angle={-30} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize:10 }} tickFormatter={v=>v.toLocaleString('vi-VN')} />
                <Tooltip content={<ChipTip />} />
                <Bar dataKey="value" name="Sản lượng" fill={C_DASH[2]} radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCardBH>
          <ChartCardBH title="Thị phần doanh số — theo NPP" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={byNpp} dataKey="value" nameKey="name"
                  cx="50%" cy="50%" outerRadius={90} innerRadius={40}
                  label={({ name, percent }) => `${(percent*100).toFixed(0)}%`} labelLine={false}>
                  {byNpp.map((_,i) => <Cell key={i} fill={C_DASH[i%C_DASH.length]} />)}
                </Pie>
                <Tooltip formatter={(v,n) => [(v/1e6).toFixed(1)+' tr', n]} />
                <Legend iconSize={10} wrapperStyle={{ fontSize:10 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCardBH>
          <ChartCardBH title="Doanh số theo Vùng (triệu đồng)" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byRegion} margin={{ left:0, right:10, bottom:40 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize:9 }} angle={-30} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize:10 }} tickFormatter={v=>(v/1e6).toFixed(0)} />
                <Tooltip content={<ChipTip money />} />
                <Bar dataKey="value" name="Doanh số" fill={C_DASH[4]} radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCardBH>
        </div>
      </div>
    </div>
  );
}

function GiamSatDashboardPanel() {
  const [rawData, setRawData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const [slicers, setSlicers] = useState({ year:[], month:[], branch:[], type:[] });

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`${REPORTS_URL}/reports/sellout`, { headers: reportHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      setRawData(j.rows || []);
    } catch (e) { setError('Không lấy được dữ liệu: ' + e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  const setSlicer = (key) => (val) => setSlicers((s) => ({ ...s, [key]: val }));

  const opts = useMemo(() => ({
    year:   [...new Set(rawData.map(r=>r.so_order_year).filter(Boolean))].sort((a,b)=>a-b).map(v=>({label:String(v),value:v})),
    month:  [...new Set(rawData.map(r=>r.so_order_month).filter(Boolean))].sort((a,b)=>a-b).map(v=>({label:`Tháng ${v}`,value:v})),
    branch: [...new Set(rawData.map(r=>r.branch_name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map(v=>({label:v,value:v})),
    type:   [...new Set(rawData.map(r=>r.sos_order_type_vn).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map(v=>({label:v,value:v})),
  }), [rawData]);

  const data = useMemo(() => rawData.filter(r => {
    if (slicers.year.length   && !slicers.year.includes(r.so_order_year))     return false;
    if (slicers.month.length  && !slicers.month.includes(r.so_order_month))   return false;
    if (slicers.branch.length && !slicers.branch.includes(r.branch_name))     return false;
    if (slicers.type.length   && !slicers.type.includes(r.sos_order_type_vn)) return false;
    return true;
  }), [rawData, slicers]);

  const kpi = useMemo(() => ({
    ds:  data.reduce((s,r) => s + (Number(r.line_amount_after_tax)||0), 0),
    sl:  data.reduce((s,r) => s + (Number(r.quantity)||0), 0),
    don: new Set(data.map(r=>r.so_order_number)).size,
    gs:  new Set(data.map(r=>r.supervisor_name).filter(Boolean)).size,
  }), [data]);

  const byGs = useMemo(() =>
    groupSumBH(data, r=>r.supervisor_name, r=>r.line_amount_after_tax).sort((a,b)=>b.value-a.value),
  [data]);

  const byGsSl = useMemo(() =>
    groupSumBH(data, r=>r.supervisor_name, r=>r.quantity).sort((a,b)=>b.value-a.value),
  [data]);

  const byRoute = useMemo(() =>
    groupSumBH(data, r=>r.route_name||r.route_code, r=>r.line_amount_after_tax).sort((a,b)=>b.value-a.value).slice(0,10),
  [data]);

  const byMonthGs = useMemo(() => {
    const map = {};
    const gsList = new Set();
    for (const r of data) {
      if (!r.so_order_year || !r.so_order_month) continue;
      const key = `${String(r.so_order_month).padStart(2,'0')}/${r.so_order_year}`;
      const gs = r.supervisor_name || '(Không rõ)';
      if (!map[key]) map[key] = { month: key };
      map[key][gs] = (map[key][gs] || 0) + (Number(r.line_amount_after_tax)||0);
      gsList.add(gs);
    }
    const rows = Object.values(map).sort((a,b) => {
      const [ma,ya] = a.month.split('/'), [mb,yb] = b.month.split('/');
      return (ya-yb)||(ma-mb);
    });
    return { rows, gsList: [...gsList].sort((a,b)=>a.localeCompare(b,'vi')) };
  }, [data]);

  if (loading) return (
    <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center' }}>
      <Spin tip="Đang tải dashboard Giám sát..." />
    </div>
  );
  if (error) return (
    <div style={{ padding: 24 }}>
      <Alert type="error" message={error} action={<Button size="small" onClick={load}>Thử lại</Button>} showIcon />
    </div>
  );

  return (
    <div style={{ display:'flex', flex:1, overflow:'hidden' }}>
      {/* Left slicers */}
      <div style={{ width:210, flexShrink:0, borderRight:'1px solid #e8e8e8',
        padding:'14px 12px', overflowY:'auto', background:'#fafafa' }}>
        <div style={{ fontSize:11, fontWeight:800, color:'#1a3877', marginBottom:12,
          letterSpacing:1, textTransform:'uppercase' }}>Bộ lọc</div>
        <SlicerBH label="Năm"     options={opts.year}   value={slicers.year}   onChange={setSlicer('year')} />
        <SlicerBH label="Tháng"   options={opts.month}  value={slicers.month}  onChange={setSlicer('month')} />
        <SlicerBH label="NPP"     options={opts.branch} value={slicers.branch} onChange={setSlicer('branch')} />
        <SlicerBH label="Loại ĐH" options={opts.type}   value={slicers.type}   onChange={setSlicer('type')} />
        {Object.values(slicers).some(v=>v.length>0) && (
          <Button size="small" type="link" style={{ padding:0, fontSize:11 }}
            onClick={() => setSlicers({ year:[], month:[], branch:[], type:[] })}>
            Xóa bộ lọc
          </Button>
        )}
      </div>

      {/* Chart area */}
      <div style={{ flex:1, overflowY:'auto', padding:16, background:'#f5f7fa' }}>
        <div style={{ fontWeight:800, fontSize:15, color:'#1a3877', marginBottom:12,
          letterSpacing:0.5, textTransform:'uppercase' }}>
          Dashboard Giám sát — Hiệu suất bán hàng
        </div>

        {/* KPI row */}
        <div style={{ display:'flex', gap:10, marginBottom:14, flexWrap:'wrap' }}>
          {[
            { label:'Tổng Doanh Số',    value:(kpi.ds/1e6).toFixed(1)+' tr', sub:'VNĐ (sau thuế)', color:'#1a3877' },
            { label:'Tổng Sản Lượng',   value:Number(kpi.sl).toLocaleString('vi-VN'), sub:'đơn vị', color:'#52c41a' },
            { label:'Số Giám sát',      value:Number(kpi.gs).toLocaleString('vi-VN'), sub:'giám sát', color:'#722ed1' },
            { label:'Tổng Đơn Hàng',    value:Number(kpi.don).toLocaleString('vi-VN'), sub:'đơn', color:'#fa8c16' },
          ].map(k => (
            <div key={k.label} style={{ flex:1, minWidth:140, background:'#fff', borderRadius:8,
              border:'1px solid #e8e8e8', padding:'12px 14px' }}>
              <div style={{ fontSize:10, color:'#888', fontWeight:700, textTransform:'uppercase',
                letterSpacing:'0.5px', marginBottom:2 }}>{k.label}</div>
              <div style={{ fontSize:22, fontWeight:800, color:k.color }}>{k.value}</div>
              <div style={{ fontSize:10, color:'#bbb' }}>{k.sub}</div>
            </div>
          ))}
        </div>

        {/* Row 1: DS theo Giám sát (bar ngang) | DS theo tháng per Giám sát (line) */}
        <div style={{ display:'flex', gap:10, marginBottom:10 }}>
          <ChartCardBH title="Doanh số theo Giám sát (triệu đồng)" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byGs} layout="vertical" margin={{ left:8, right:20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize:10 }} tickFormatter={v=>(v/1e6).toFixed(0)} />
                <YAxis type="category" dataKey="name" width={150} tick={{ fontSize:10 }} />
                <Tooltip content={<ChipTip money />} />
                <Bar dataKey="value" name="Doanh số" fill={C_DASH[5]} radius={[0,3,3,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCardBH>
          <ChartCardBH title="Doanh số theo tháng — phân theo Giám sát (triệu đồng)" flex={3}>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={byMonthGs.rows} margin={{ left:0, right:20, bottom:10 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{ fontSize:10 }} />
                <YAxis tick={{ fontSize:10 }} tickFormatter={v=>(v/1e6).toFixed(0)} width={50} />
                <Tooltip content={<ChipTip money />} />
                <Legend iconSize={10} wrapperStyle={{ fontSize:10 }} />
                {byMonthGs.gsList.map((gs,i) => (
                  <Line key={gs} type="monotone" dataKey={gs} stroke={C_DASH[i%C_DASH.length]}
                    strokeWidth={2} dot={{ r:3 }} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </ChartCardBH>
        </div>

        {/* Row 2: SL theo Giám sát | Thị phần DS | DS theo Tuyến top 10 */}
        <div style={{ display:'flex', gap:10 }}>
          <ChartCardBH title="Sản lượng theo Giám sát" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byGsSl} margin={{ left:0, right:10, bottom:40 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize:9 }} angle={-30} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize:10 }} tickFormatter={v=>v.toLocaleString('vi-VN')} />
                <Tooltip content={<ChipTip />} />
                <Bar dataKey="value" name="Sản lượng" fill={C_DASH[2]} radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCardBH>
          <ChartCardBH title="Thị phần doanh số — theo Giám sát" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={byGs} dataKey="value" nameKey="name"
                  cx="50%" cy="50%" outerRadius={90} innerRadius={40}
                  label={({ name, percent }) => `${(percent*100).toFixed(0)}%`} labelLine={false}>
                  {byGs.map((_,i) => <Cell key={i} fill={C_DASH[i%C_DASH.length]} />)}
                </Pie>
                <Tooltip formatter={(v,n) => [(v/1e6).toFixed(1)+' tr', n]} />
                <Legend iconSize={10} wrapperStyle={{ fontSize:10 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCardBH>
          <ChartCardBH title="Doanh số theo Tuyến — top 10 (triệu đồng)" flex={2}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byRoute} layout="vertical" margin={{ left:8, right:20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize:10 }} tickFormatter={v=>(v/1e6).toFixed(0)} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize:10 }} />
                <Tooltip content={<ChipTip money />} />
                <Bar dataKey="value" name="Doanh số" fill={C_DASH[6]} radius={[0,3,3,0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCardBH>
        </div>
      </div>
    </div>
  );
}

export default function SalesReportPage() {
  const [view, setView] = useState('list');
  const [selected, setSelected] = useState(null);
  const [activeTab, setActiveTab] = useState('Tất cả');
  const [searchText, setSearchText] = useState('');
  const [filterOpen, setFilterOpen] = useState(true);

  const [allData, setAllData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [fetchedAt, setFetchedAt] = useState(null);

  // filters: { fieldKey: selectedValues[] }
  const [filters, setFilters] = useState({});

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${REPORTS_URL}/reports/sellout`, { headers: reportHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setAllData(json.rows || []);
      setFetchedAt(new Date());
      setLoaded(true);
    } catch (e) {
      setError('Không lấy được dữ liệu: ' + e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Options for each slicer dropdown, derived from raw data
  const slicerOpts = useMemo(() => {
    const result = {};
    const allKeys = new Set(
      Object.values(CARD_CONFIGS).flatMap(c => c.slicers.map(s => s.key))
    );
    for (const key of allKeys) {
      const vals = [...new Set(allData.map(r => r[key]).filter(v => v != null))];
      // Sort numerically for year/month, alphabetically for others
      if (key === 'so_order_year' || key === 'so_order_month') {
        vals.sort((a, b) => a - b);
      } else {
        vals.sort((a, b) => String(a).localeCompare(String(b), 'vi'));
      }
      result[key] = vals.map(v => ({ label: String(v), value: v }));
    }
    return result;
  }, [allData]);

  const cardConfig = selected ? CARD_CONFIGS[selected.id] : null;

  const filteredData = useMemo(() => {
    if (!cardConfig) return [];
    return allData.filter(row => {
      for (const { key } of cardConfig.slicers) {
        const sel = filters[key];
        if (sel && sel.length > 0 && !sel.includes(row[key])) return false;
      }
      return true;
    });
  }, [allData, cardConfig, filters]);

  const activeFilterCount = useMemo(() =>
    Object.values(filters).reduce((n, v) => n + (v?.length || 0), 0),
  [filters]);

  const exportCSV = () => {
    if (!filteredData.length || !cardConfig) return;
    const cols = cardConfig.columns.map(c => c.dataIndex);
    const headers = cardConfig.columns.map(c => c.title);
    const csv = [
      headers.join(','),
      ...filteredData.map(r => cols.map(k => JSON.stringify(r[k] ?? '')).join(',')),
    ].join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selected.title.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openReport = (card) => {
    setSelected(card);
    setFilters({});
    setView('detail');
    if (!DASHBOARD_IDS.has(card.id)) {
      setLoaded(false);
      setAllData([]);
    }
  };

  useEffect(() => {
    if (selected && !DASHBOARD_IDS.has(selected.id) && !loaded && !loading) {
      fetchData();
    }
  }, [selected, loaded, loading, fetchData]);

  const visibleCards = useMemo(() => REPORT_CARDS.filter(c => {
    if (!canViewCard(c)) return false;
    if (activeTab !== 'Tất cả' && c.tag !== activeTab) return false;
    const q = searchText.toLowerCase();
    if (q && !c.title.toLowerCase().includes(q) && !c.desc.toLowerCase().includes(q)) return false;
    return true;
  }), [activeTab, searchText]);

  /* ─── LIST VIEW ─── */
  if (view === 'list') {
    return (
      <div style={{ background: '#fff', minHeight: 'calc(100vh - 130px)' }}>
        <div style={{ padding: '16px 24px 0', borderBottom: '1px solid #e8e8e8' }}>
          <div style={{ color: '#1a3877', fontSize: 11, fontWeight: 700, letterSpacing: 2, marginBottom: 2 }}>
            BC BÁN HÀNG
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: 0.5, marginBottom: 12 }}>
            SELECT REPORT
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            {TABS.map(t => (
              <button key={t} onClick={() => setActiveTab(t)} style={{
                border: 'none', background: 'none', cursor: 'pointer',
                padding: '8px 0', fontSize: 13,
                borderBottom: activeTab === t ? '2px solid #1a3877' : '2px solid transparent',
                fontWeight: activeTab === t ? 700 : 400,
                color: activeTab === t ? '#1a3877' : '#666',
              }}>{t}</button>
            ))}
            <div style={{ flex: 1 }} />
            <Input
              placeholder="Search reports..."
              prefix={<SearchOutlined style={{ color: '#aaa' }} />}
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              style={{ width: 240 }}
              size="small"
            />
          </div>
        </div>

        <div style={{
          padding: 24,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: 16,
        }}>
          {visibleCards.map(card => (
            <ReportCard key={card.id} card={card} onClick={() => openReport(card)} />
          ))}
        </div>
      </div>
    );
  }

  /* ─── DETAIL VIEW ─── */
  const isDashboard = selected && DASHBOARD_IDS.has(selected.id);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 130px)', background: '#fff' }}>
      {/* Top action bar */}
      <div style={{ borderBottom: '1px solid #e8e8e8', padding: '8px 16px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Button
            type="text" size="small" icon={<ArrowLeftOutlined />}
            onClick={() => setView('list')}
            style={{ color: '#1a3877', paddingLeft: 0, fontWeight: 500 }}
          >
            Back to report list
          </Button>
          <span style={{ color: '#ddd' }}>|</span>
          <div>
            <div style={{ fontSize: 10, color: '#1a3877', fontWeight: 700, letterSpacing: 1.5, lineHeight: 1 }}>REPORT</div>
            <div style={{ fontWeight: 800, fontSize: 13, letterSpacing: 0.5, lineHeight: 1.4, marginTop: 2 }}>
              {selected?.title}
            </div>
          </div>
          <div style={{ flex: 1 }} />
          {!isDashboard && (
            <>
              <Button
                type="primary" icon={<ReloadOutlined />}
                onClick={fetchData} loading={loading}
                style={{ background: '#1a3877', borderColor: '#1a3877' }}
              >
                {loaded ? 'Làm mới' : 'Tải báo cáo'}
              </Button>
              <Button
                icon={<FileExcelOutlined />}
                onClick={exportCSV}
                disabled={!loaded}
                style={loaded ? { background: '#217346', borderColor: '#217346', color: '#fff' } : {}}
              >
                Export CSV
              </Button>
              {fetchedAt && (
                <Text style={{ fontSize: 11, color: '#999' }}>
                  {fetchedAt.toLocaleTimeString('vi-VN')}
                </Text>
              )}
              {loaded && (
                <Tag color="blue" style={{ fontSize: 11 }}>
                  {filteredData.length.toLocaleString()} / {allData.length.toLocaleString()} dòng
                </Tag>
              )}
            </>
          )}
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* Filter panel - only for data cards */}
        {!isDashboard && filterOpen && cardConfig && (
          <div style={{
            width: 230, flexShrink: 0, borderRight: '1px solid #e8e8e8',
            overflowY: 'auto', padding: '14px 14px',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span style={{ fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                <FilterOutlined />
                Filters
                {activeFilterCount > 0 && (
                  <Tag color="blue" style={{ fontSize: 10, margin: 0, padding: '0 5px' }}>{activeFilterCount}</Tag>
                )}
              </span>
              {activeFilterCount > 0 && (
                <Button
                  type="link" size="small"
                  onClick={() => setFilters({})}
                  style={{ padding: 0, fontSize: 11, color: '#1a3877' }}
                >
                  Clear all
                </Button>
              )}
            </div>

            {cardConfig.slicers.map(({ key, label }) => (
              <div key={key} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#555', letterSpacing: 0.6, marginBottom: 5, textTransform: 'uppercase' }}>
                  {label}
                </div>
                <Select
                  mode="multiple"
                  size="small"
                  allowClear
                  placeholder="-- Tất cả --"
                  style={{ width: '100%' }}
                  options={slicerOpts[key] || []}
                  value={filters[key] || []}
                  maxTagCount={1}
                  onChange={v => setFilters(f => ({ ...f, [key]: v }))}
                />
              </div>
            ))}
          </div>
        )}

        {/* Filter toggle - only for data cards */}
        {!isDashboard && (
          <button
            onClick={() => setFilterOpen(o => !o)}
            style={{
              width: 18, flexShrink: 0, background: '#f5f5f5',
              border: 'none', borderRight: '1px solid #e8e8e8',
              cursor: 'pointer', display: 'flex', alignItems: 'center',
              justifyContent: 'center', color: '#888', fontSize: 13,
            }}
          >
            {filterOpen ? '‹' : '›'}
          </button>
        )}

        {/* Main content */}
        <div style={{ flex: 1, overflow: isDashboard ? 'hidden' : 'auto',
          padding: isDashboard ? 0 : 16, background: '#fafafa',
          display: isDashboard ? 'flex' : 'block' }}>
          {/* Dashboard */}
          {isDashboard && selected.id === 'dashboard'          && <SalesDashboardPanel />}
          {isDashboard && selected.id === 'dashboard_npp'      && <NppDashboardPanel />}
          {isDashboard && selected.id === 'dashboard_giam_sat' && <GiamSatDashboardPanel />}
          {isDashboard && !['dashboard','dashboard_npp','dashboard_giam_sat'].includes(selected.id) && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', height: '70%', gap: 16 }}>
              <BarChartOutlined style={{ fontSize: 72, color: '#1a3877', opacity: 0.12 }} />
              <div style={{ fontWeight: 700, fontSize: 16, color: '#333' }}>{selected.title}</div>
              <div style={{ fontSize: 14, color: '#888', textAlign: 'center', maxWidth: 420 }}>
                Dashboard đang được phát triển.
              </div>
            </div>
          )}

          {/* Data table */}
          {!isDashboard && (
            <>
              {error && <Alert type="error" message={error} style={{ marginBottom: 12 }} />}

              {!loaded && !loading && (
                <div style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  justifyContent: 'center', height: '70%', gap: 16,
                }}>
                  <BarChartOutlined style={{ fontSize: 60, color: '#1a3877', opacity: 0.15 }} />
                  <Text style={{ fontSize: 15, color: '#666' }}>
                    Nhấn <b style={{ color: '#1a3877' }}>"Tải báo cáo"</b> để xem dữ liệu
                  </Text>
                  <Button type="primary" icon={<ReloadOutlined />} onClick={fetchData}
                    style={{ background: '#1a3877', borderColor: '#1a3877' }}>
                    Tải báo cáo ngay
                  </Button>
                </div>
              )}

              {loading && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50%' }}>
                  <Spin size="large" tip="Đang tải dữ liệu từ DWH..." />
                </div>
              )}

              {!loading && loaded && cardConfig && (
                <Table
                  dataSource={filteredData}
                  columns={cardConfig.columns}
                  rowKey={(_, i) => i}
                  size="small"
                  scroll={{ x: 'max-content', y: 'calc(100vh - 290px)' }}
                  pagination={{
                    pageSize: 100,
                    showSizeChanger: true,
                    pageSizeOptions: [50, 100, 200, 500],
                    showTotal: (total, [from, to]) => `${from.toLocaleString()}–${to.toLocaleString()} / ${total.toLocaleString()} dòng`,
                  }}
                  style={{ background: '#fff' }}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
