import { Row, Col, Typography, Alert } from 'antd';
import { getCurrentUser } from '../../utils/auth';
import AiChatWidget from '../../components/AiChatWidget';
import StockRiskWidget from '../../components/StockRiskWidget';
import AnomalyWidget from '../../components/AnomalyWidget';

const { Title, Paragraph } = Typography;

// Trang chu - gom ca 3 tinh nang AI (Chatbot hoi-dap, Canh bao ton kho AI-02, Phat hien bat
// thuong AI-03) de NPP/quan ly dung ngay khi vao trang, khong phai di tim trong menu. Chi danh
// cho ADMIN/WAREHOUSE_MANAGER, khong hien cho NVBH (SALES_STAFF) theo dung yeu cau nghiep vu.
//
// Bo cuc theo MUC DO UU TIEN: "Du bao het hang" (AI chinh - NPP xem hang nao sap het de nhap them,
// co nut tao Yeu cau mua hang) chiem hang tren cung, rong het chieu ngang. Hang duoi: Chatbot (hoi
// khi can) + "Nhap/xuat bat thuong" thu gon (tinh nang phu, chi top 3).
export default function Home() {
  const user = getCurrentUser();
  // AI cap cho ca adminHO lan adminNPP: cac service AI tu ep pham vi theo JWT - adminNPP chi thay
  // ket qua AI cua chinh NPP minh (xem ai-services/common/auth_scope.py).
  const canUseAi = !!user;

  return (
    <div>
      <Title level={3}>Chào {user?.fullName || user?.username || 'bạn'} 👋</Title>
      <Paragraph type="secondary">
        Tổng quan hệ thống quản lý kho ERPQLKHO.
      </Paragraph>

      {canUseAi ? (
        <>
          {/* AI CHINH: Du bao het hang - NPP can biet hang nao sap het de nhap them ma ban. */}
          <Row style={{ marginBottom: 16 }}>
            <Col span={24}>
              <StockRiskWidget />
            </Col>
          </Row>
          {/* Cong cu phu: hoi dap + canh bao nhap/xuat bat thuong (gon, chi top 3). */}
          <Row gutter={[16, 16]}>
            <Col xs={24} xl={16}>
              <AiChatWidget />
            </Col>
            <Col xs={24} xl={8}>
              <AnomalyWidget compact />
            </Col>
          </Row>
        </>
      ) : (
        <Alert
          type="info"
          showIcon
          message="Tính năng AI dành cho Quản lý/Nhà phân phối"
          description="Tài khoản của bạn hiện chưa được cấp quyền sử dụng các tính năng AI trên trang chủ."
        />
      )}
    </div>
  );
}
