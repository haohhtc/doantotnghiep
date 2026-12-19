import { useEffect, useMemo, useState } from 'react';
import { Modal, Checkbox, Tree, List, message, Spin, Typography } from 'antd';
import axiosClient from '../api/axiosClient';

const { Text } = Typography;

// Khop dung nhan voi cac action dang dung trong PermissionCatalog.java (Backend).
const ACTION_LABELS = {
  view: 'Xem', create: 'Tạo', edit: 'Sửa', delete: 'Xóa',
  confirm: 'Duyệt/Xác nhận', cancel: 'Hủy',
  confirm_send: 'Xác nhận xuất (kho nguồn)', confirm_receive: 'Xác nhận nhận (kho đích)',
  convert: 'Chuyển thành phiếu nhập',
};

function parseCodes(csv) {
  return (csv || '').split(',').map((code) => code.trim()).filter(Boolean);
}

export default function PermissionsModal({ user, role, onClose, onSaved }) {
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeGroup, setActiveGroup] = useState(null);
  const [extraCodes, setExtraCodes] = useState(() => parseCodes((role || user).permissions));

  const isAdmin = (role || user?.role)?.code === 'ADMIN';
  const inherited = new Set(parseCodes(user?.role?.permissions));

  useEffect(() => {
    let cancelled = false;
    axiosClient.get('/permissions/catalog')
      .then(({ data }) => {
        if (cancelled) return;
        setCatalog(data.data);
        setActiveGroup(data.data[0]?.code || null);
      })
      .catch((err) => {
        if (!cancelled) message.error(err.response?.data?.message || 'Không tải được danh mục quyền');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const allCodes = useMemo(
    () => catalog.flatMap((g) => g.pages.flatMap((p) => p.actions.map((a) => `${p.code}:${a}`))),
    [catalog]
  );
  const checked = new Set(isAdmin ? allCodes : [...inherited, ...extraCodes]);
  const editableCodes = (codes) => codes.filter((code) => !inherited.has(code));
  const grantAllChecked = allCodes.length > 0 && allCodes.every((code) => checked.has(code));

  function toggleCodes(codes, selected) {
    const editable = new Set(editableCodes(codes));
    setExtraCodes((previous) => {
      const remaining = previous.filter((code) => !editable.has(code));
      return selected ? [...remaining, ...editable] : remaining;
    });
  }

  const currentGroup = catalog.find((g) => g.code === activeGroup);
  const groupCodes = currentGroup ? currentGroup.pages.flatMap((p) => p.actions.map((a) => `${p.code}:${a}`)) : [];
  const groupAllChecked = groupCodes.length > 0 && groupCodes.every((code) => checked.has(code));
  const groupSomeChecked = groupCodes.some((code) => checked.has(code));
  const checkedKeys = { checked: groupCodes.filter((code) => checked.has(code)), halfChecked: [] };

  const treeData = (currentGroup?.pages || []).map((page) => {
    const children = page.actions.map((action) => {
      const key = `${page.code}:${action}`;
      return { key, title: ACTION_LABELS[action] || action, disableCheckbox: inherited.has(key) };
    });
    if (children.every(({ key }) => checked.has(key))) {
      checkedKeys.checked.push(page.code);
    } else if (children.some(({ key }) => checked.has(key))) {
      checkedKeys.halfChecked.push(page.code);
    }
    return {
      key: page.code,
      title: page.label,
      disableCheckbox: children.every(({ disableCheckbox }) => disableCheckbox),
      children,
    };
  });

  function handleSave() {
    setSaving(true);
    axiosClient
      .put(role ? `/roles/${role.id}/permissions` : `/users/${user.id}/permissions`,
        editableCodes(extraCodes).filter((code) => allCodes.includes(code)))
      .then(() => {
        message.success('Đã cập nhật phân quyền');
        onSaved?.();
        onClose();
      })
      .catch((err) => message.error(err.response?.data?.message || 'Cập nhật phân quyền thất bại'))
      .finally(() => setSaving(false));
  }

  return (
    <Modal
      title={`Phân quyền - ${role?.name || user?.username}`}
      open
      onCancel={onClose}
      onOk={isAdmin ? onClose : handleSave}
      okText={isAdmin ? 'Đóng' : 'Lưu'}
      cancelButtonProps={isAdmin ? { style: { display: 'none' } } : undefined}
      confirmLoading={saving}
      okButtonProps={{ disabled: !isAdmin && allCodes.length === 0 }}
      width={720}
      destroyOnHidden
    >
      {loading ? (
        <Spin />
      ) : (
        <>
          {isAdmin && (
            <Text type="warning" style={{ display: 'block', marginBottom: 12 }}>
              Quản trị viên luôn có toàn bộ quyền - chỉ xem, không sửa được ở đây.
            </Text>
          )}
          {!isAdmin && inherited.size > 0 && (
            <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
              Các ô đã khóa là quyền kế thừa từ vai trò {user.role.name}.
            </Text>
          )}
          <Checkbox checked={grantAllChecked} disabled={isAdmin || editableCodes(allCodes).length === 0} onChange={(e) => toggleCodes(allCodes, e.target.checked)} style={{ marginBottom: 12 }}>
            Cấp tất cả quyền
          </Checkbox>
          <div style={{ display: 'flex', gap: 16, border: '1px solid #f0f0f0', borderRadius: 4 }}>
            <div style={{ width: 220, borderRight: '1px solid #f0f0f0', maxHeight: 420, overflowY: 'auto' }}>
              <List
                size="small"
                dataSource={catalog}
                renderItem={(g) => {
                  const total = g.pages.reduce((sum, p) => sum + p.actions.length, 0);
                  return (
                    <List.Item
                      onClick={() => setActiveGroup(g.code)}
                      style={{
                        cursor: 'pointer',
                        padding: '8px 12px',
                        background: activeGroup === g.code ? '#f0f5ff' : undefined,
                        fontWeight: activeGroup === g.code ? 600 : 400,
                      }}
                    >
                      {g.label} ({total})
                    </List.Item>
                  );
                }}
              />
            </div>
            <div style={{ flex: 1, padding: 12, maxHeight: 420, overflowY: 'auto' }}>
              <Checkbox
                checked={groupAllChecked}
                indeterminate={!groupAllChecked && groupSomeChecked}
                disabled={isAdmin || editableCodes(groupCodes).length === 0}
                onChange={(e) => toggleCodes(groupCodes, e.target.checked)}
                style={{ marginBottom: 8 }}
              >
                Chọn tất cả
              </Checkbox>
              <Tree
                checkable
                disabled={isAdmin}
                treeData={treeData}
                checkStrictly
                checkedKeys={checkedKeys}
                onCheck={(_, { node }) => {
                  const codes = node.children?.map(({ key }) => key) || [node.key];
                  toggleCodes(codes, !codes.every((code) => checked.has(code)));
                }}
                defaultExpandAll
              />
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
