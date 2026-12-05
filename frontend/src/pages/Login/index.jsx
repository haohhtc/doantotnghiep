import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Form, Input, Button, Switch, Typography, message } from 'antd';
import { LoginOutlined } from '@ant-design/icons';
import axiosClient from '../../api/axiosClient';
import { getTenantCode, setTenantCode } from '../../state/tenantStore';

const { Title, Text, Link } = Typography;

// Goi that POST /api/auth/login (backend/.../auth/controller/AuthController.java).
// Luu JWT that vao localStorage - axiosClient tu gan vao header cho moi request sau do.
// Nhap tay Ma cong ty (vd ORN/ACE/BEL) - khong co danh sach chon, Header trong he thong cung khong
// hien Cong ty (chi co Chi nhanh). Moi Cong ty la 1 database rieng (co bang user rieng), header X-Tenant
// cua chinh request dang nhap quyet dinh Backend kiem tra tai khoan trong database nao.
export default function LoginPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [tenants, setTenants] = useState([]);
  const [form] = Form.useForm();

  useEffect(() => {
    // Vao man Login = da dang xuat: bo token/user cu (vd token cap luc ma cong ty con la "ORI") de
    // khong bi gan nham vao request dang nhap moi.
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    axiosClient
      .get('/tenants', { skipCache: true })
      .then(({ data }) => {
        const list = data.data || [];
        setTenants(list);
        // Dien lai cong ty dung lan truoc CHI KHI ma do con ton tai (ma cu nhu "ORI" da doi thanh
        // "ORN" -> xoa di, bat chon lai, tranh dang nhap vao 1 cong ty khong con).
        const saved = getTenantCode();
        if (saved && list.some((t) => t.code === saved)) {
          form.setFieldsValue({ tenantCode: saved });
        } else {
          setTenantCode(null);
          form.setFieldsValue({ tenantCode: undefined });
        }
      })
      .catch(() => setTenants([]));
  }, [form]);

  function handleFinish(values) {
    const code = values.tenantCode.trim().toUpperCase();
    if (tenants.length && !tenants.some((t) => t.code === code)) {
      form.setFields([{ name: 'tenantCode', errors: ['Mã công ty không tồn tại'] }]);
      return;
    }
    setTenantCode(code);
    setLoading(true);
    axiosClient
      .post('/auth/login', { username: values.username, password: values.password })
      .then(({ data }) => {
        const { token, username, fullName, role, branchCode, branchName, branches, permissions, headOffice } =
          data.data;
        localStorage.setItem('token', token);
        // Moi lan dang nhap mac dinh chon HO (Tru so chinh) - BranchContext tu chon HO khi khong con
        // lua chon cu (xem contexts/BranchContext.jsx).
        localStorage.removeItem('selectedBranchId');
        localStorage.setItem(
          'user',
          JSON.stringify({ username, fullName, role, branchCode, branchName, branches, permissions, headOffice })
        );
        message.success('Đăng nhập thành công');
        navigate('/');
      })
      .catch((err) => {
        message.error(err.response?.data?.message || 'Đăng nhập thất bại - kiểm tra lại tài khoản/mật khẩu');
      })
      .finally(() => setLoading(false));
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background:
          'radial-gradient(circle at 12% 78%, rgba(217, 70, 239, 0.55) 0%, transparent 42%),' +
          'radial-gradient(circle at 88% 18%, rgba(30, 27, 75, 0.75) 0%, transparent 48%),' +
          'radial-gradient(circle at 82% 85%, rgba(191, 219, 254, 0.65) 0%, transparent 55%),' +
          'linear-gradient(135deg, #4a0e2e 0%, #4c1d95 30%, #4338ca 55%, #3b82f6 75%, #dbeafe 100%)',
        padding: 16,
      }}
    >
      <Title
        level={2}
        style={{
          marginBottom: 24,
          letterSpacing: 2,
          fontWeight: 800,
          background: 'linear-gradient(90deg, #22d3ee, #6366f1, #d946ef)',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }}
      >
        ERP QLKHO
      </Title>

      <div
        style={{
          width: 440,
          maxWidth: '100%',
          background: '#fff',
          borderRadius: 8,
          padding: '32px 32px 28px',
          boxShadow: '0 16px 40px rgba(0,0,0,0.3)',
        }}
      >
        <Title level={3} style={{ margin: 0 }}>
          Đăng nhập
        </Title>
        <div style={{ borderBottom: '1px solid #f0f0f0', margin: '16px 0 20px' }} />

        <div style={{ marginBottom: 16 }}>
          <Text type="secondary">Chưa có tài khoản? </Text>
          <Link>Đăng ký</Link>
        </div>

        <Form form={form} layout="vertical" onFinish={handleFinish} requiredMark={false}>
          <Form.Item
            name="tenantCode"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã công ty' }]}
            normalize={(v) => (v || '').toUpperCase()}
          >
            <Input size="large" variant="filled" placeholder="Mã công ty" autoComplete="organization" />
          </Form.Item>

          <Form.Item name="username" rules={[{ required: true, message: 'Vui lòng nhập tên đăng nhập' }]}>
            <Input size="large" variant="filled" placeholder="Tên đăng nhập hoặc email" />
          </Form.Item>

          <Form.Item name="password" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}>
            <Input.Password size="large" variant="filled" placeholder="Mật khẩu" />
          </Form.Item>

          <Form.Item style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Form.Item name="remember" valuePropName="checked" noStyle>
                  <Switch size="small" />
                </Form.Item>
                <Text>Ghi nhớ đăng nhập</Text>
              </span>
              <Link>Quên mật khẩu?</Link>
            </div>
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            block
            size="large"
            loading={loading}
            icon={<LoginOutlined />}
            style={{ background: '#4750d6', borderColor: '#4750d6' }}
          >
            Đăng nhập
          </Button>
        </Form>
      </div>
    </div>
  );
}
