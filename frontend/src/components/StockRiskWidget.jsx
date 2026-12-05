import { useEffect, useState } from 'react';
import { Card, Table, Tag, Spin, Alert, Typography, Space, Row, Col, Tooltip, Button } from 'antd';
import { WarningOutlined, QuestionCircleOutlined, ShoppingCartOutlined } from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import { fetchStockRisk, aiBranchCode } from '../api/aiClient';
import { useBranch } from '../contexts/BranchContext';
import { hasPermission } from '../utils/auth';

const { Text } = Typography;

// Widget AI CHINH cua trang chu: "Du bao het hang" (AI-02, ai-services/stock-risk qua Gateway).
// Muc dich: giup NPP biet NGAY mat hang nao sap het de nhap them ma ban - nen trinh bay theo huong
// HANH DONG: danh sach "can nhap" + so luong goi y + nut tao Yeu cau mua hang dien san (trang
// /purchase/purchase-request doc location.state.aiReorder).
//   - "Du ban ~X ngay" = ton hien tai / (nhu cau AI du bao 14 ngay / 14)
//   - "Nen nhap"       = goi y cua service (dua ton len 1,5 lan nhu cau 14 ngay)
// Phan loai giu nguyen logic service: HIGH = ton < nhu cau 14 ngay, MEDIUM = < 1,5 lan, LOW = du.
const HORIZON_DAYS = 14;
const MAX_DAYS_SHOWN = 180;
const fmt = (n) => Math.round(n).toLocaleString('vi-VN');

const LEVEL = {
  HIGH: { label: 'Sắp hết hàng', hint: `Tồn kho không đủ bán ${HORIZON_DAYS} ngày tới - cần nhập ngay`, color: '#cf1322', bg: '#fff1f0', border: '#ffccc7', tag: 'red' },
  MEDIUM: { label: 'Nên nhập sớm', hint: `Đủ bán ${HORIZON_DAYS} ngày nhưng dưới mức an toàn (1,5 lần nhu cầu)`, color: '#ad6800', bg: '#fffbe6', border: '#ffe58f', tag: 'gold' },
  LOW: { label: 'Đủ hàng', hint: 'Tồn kho đủ bán lâu dài theo dự báo', color: '#389e0d', bg: '#f6ffed', border: '#b7eb8f', tag: 'green' },
};

function daysOfCover(r) {
  if (r.forecastDemand == null) return null;
  const perDay = r.forecastDemand / HORIZON_DAYS;
  if (perDay <= 0) return Infinity;
  return r.currentStock / perDay;
}

function coverText(days) {
  if (days == null) return 'Chưa dự báo được';
  if (days === Infinity) return 'Chưa có nhu cầu bán';
  if (days < 1) return 'Hết trong hôm nay';
  if (days > MAX_DAYS_SHOWN) return `> ${MAX_DAYS_SHOWN} ngày`;
  return `~${Math.floor(days)} ngày`;
}

export default function StockRiskWidget() {
  const { selectedBranch } = useBranch();
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [serviceDown, setServiceDown] = useState(null); // null = ok, string = ly do loi

  useEffect(() => {
    // Doi chi nhanh nhanh (vd ngay sau dang nhap HO -> NPP) -> bo qua ket qua cua request CU ve sau.
    let stale = false;
    setLoading(true);
    fetchStockRisk(undefined, aiBranchCode(selectedBranch))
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
          ? (body?.detail || body?.message || `Dịch vụ dự báo hết hàng báo lỗi (${err.response.status}).`)
          : 'Không kết nối được dịch vụ dự báo hết hàng.');
      })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [selectedBranch?.code]);

  const counts = { HIGH: 0, MEDIUM: 0, LOW: 0 };
  rows.forEach((r) => { if (counts[r.riskLevel] != null) counts[r.riskLevel] += 1; });

  const withDays = rows.map((r) => ({ ...r, days: daysOfCover(r) })).filter((r) => r.days != null);
  const needReorder = withDays
    .filter((r) => r.riskLevel === 'HIGH' || r.riskLevel === 'MEDIUM')
    .sort((a, b) => a.days - b.days);
  // Khong co gi can nhap -> van hien 3 mat hang it ngay ban nhat de nguoi dung yen tam/de y.
  const shown = needReorder.length > 0 ? needReorder : [...withDays].sort((a, b) => a.days - b.days).slice(0, 3);

  const branchCode = aiBranchCode(selectedBranch);
  const scope = branchCode ? `${selectedBranch.code} ${selectedBranch.name}` : 'tất cả chi nhánh';
  const canCreatePr = hasPermission('purchase_request:create');
  const reorderItems = needReorder.filter((r) => r.suggestedReorderQty > 0);

  function createPurchaseRequest() {
    navigate('/purchase/purchase-request', {
      state: {
        aiReorder: {
          branchId: selectedBranch?.id,
          items: reorderItems.map((r) => ({ productId: r.productId, quantity: Math.ceil(r.suggestedReorderQty) })),
        },
      },
    });
  }

  const columns = [
    {
      title: 'Sản phẩm',
      key: 'product',
      render: (_, r) => (
        <Text ellipsis style={{ maxWidth: 280 }} title={r.productName}><b>{r.productCode}</b> · {r.productName}</Text>
      ),
    },
    { title: 'Tồn hiện tại', dataIndex: 'currentStock', align: 'right', width: 110, render: fmt },
    {
      title: <Tooltip title={`Trung bình mỗi ngày trong ${HORIZON_DAYS} ngày tới, do AI dự báo từ lịch sử bán hàng`}>AI dự báo bán/ngày</Tooltip>,
      key: 'perDay', align: 'right', width: 140, render: (_, r) => fmt(r.forecastDemand / HORIZON_DAYS),
    },
    {
      title: 'Còn đủ bán', key: 'days', width: 120,
      render: (_, r) => <Tag color={LEVEL[r.riskLevel]?.tag} style={{ marginRight: 0 }}>{coverText(r.days)}</Tag>,
    },
    {
      title: <Tooltip title={`Số lượng nên nhập để tồn kho đủ bán ~${Math.round(HORIZON_DAYS * 1.5)} ngày (1,5 lần nhu cầu ${HORIZON_DAYS} ngày)`}>Nên nhập thêm</Tooltip>,
      dataIndex: 'suggestedReorderQty', align: 'right', width: 130,
      render: (v) => (v > 0 ? <Text strong type="danger">{fmt(v)}</Text> : <Text type="secondary">—</Text>),
    },
  ];

  return (
    <Card
      title={
        <Space>
          <WarningOutlined /> Dự báo hết hàng (AI)
          <Tooltip title={`AI học lịch sử bán hàng của từng sản phẩm (mô hình Holt-Winters, có tính mùa vụ theo thứ trong tuần) để dự đoán lượng bán ${HORIZON_DAYS} ngày tới, rồi so với tồn kho hiện tại để biết hàng nào sắp hết và nên nhập bao nhiêu.`}>
            <QuestionCircleOutlined style={{ color: '#8c8c8c' }} />
          </Tooltip>
        </Space>
      }
      extra={<Link to="/ai/stock-risk">Xem tất cả sản phẩm</Link>}
    >
      <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
        Hàng nào sắp hết và cần nhập thêm bao nhiêu, theo tốc độ bán AI dự báo · {scope}
      </Text>
      {serviceDown && (
        <Alert type="warning" showIcon message={serviceDown} style={{ marginBottom: 12 }} />
      )}
      {loading ? (
        <Spin tip="AI đang dự báo..." />
      ) : !serviceDown && (
        <>
          <Row gutter={8} style={{ marginBottom: 16 }}>
            {['HIGH', 'MEDIUM', 'LOW'].map((k) => (
              <Col span={8} key={k}>
                <Tooltip title={LEVEL[k].hint}>
                  <div style={{ textAlign: 'center', background: LEVEL[k].bg, border: `1px solid ${LEVEL[k].border}`, borderRadius: 8, padding: '8px 4px' }}>
                    <div style={{ color: LEVEL[k].color, fontSize: 26, fontWeight: 600, lineHeight: 1.2 }}>{counts[k]}</div>
                    <Text style={{ fontSize: 13 }}>{LEVEL[k].label}</Text>
                  </div>
                </Tooltip>
              </Col>
            ))}
          </Row>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
            <Text strong>
              {needReorder.length > 0
                ? `${needReorder.length} sản phẩm cần nhập thêm`
                : 'Chưa có sản phẩm nào cần nhập - các mặt hàng ít ngày bán nhất:'}
            </Text>
            {reorderItems.length > 0 && canCreatePr && (
              branchCode ? (
                <Button type="primary" icon={<ShoppingCartOutlined />} onClick={createPurchaseRequest}>
                  Tạo yêu cầu mua hàng ({reorderItems.length} SP)
                </Button>
              ) : (
                <Text type="secondary" style={{ fontSize: 12 }}>Chọn 1 chi nhánh ở thanh trên để tạo yêu cầu mua hàng</Text>
              )
            )}
          </div>
          <Table
            size="small"
            rowKey="productId"
            columns={columns}
            dataSource={shown}
            pagination={false}
            scroll={{ x: 640 }}
            locale={{ emptyText: 'Chưa có dữ liệu tồn kho' }}
          />
        </>
      )}
    </Card>
  );
}
