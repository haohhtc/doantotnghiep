import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useSession } from '../../ctx/SessionContext';
import { apiClient, errorMessage } from '../../api/client';
import { todayLocal } from '../../utils/date';
import { computeLine, taxRateOf } from '../../utils/pricing';

const today = todayLocal;

// Buoc 1 "them san pham vao gio" (giong preorder/new.js) - stepper +/- thay vi go tay, gia tu dong
// tra ve theo bang gia. Buoc 2 (xem lai + xac nhan) o man hinh review.js.
export default function NewVanSale() {
  const { customerId: presetCustomerId } = useLocalSearchParams();
  const { session } = useSession();
  const employee = session?.employee;
  const branchId = employee?.user?.branch?.id;

  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [vanWarehouseId, setVanWarehouseId] = useState(null);
  const [uomFactors, setUomFactors] = useState({}); // { 'groupId-uomId': factor }
  const [nvStock, setNvStock] = useState({}); // { [productId]: so luong theo DV goc }

  const [customerId, setCustomerId] = useState(presetCustomerId ? Number(presetCustomerId) : null);
  const [quantities, setQuantities] = useState({});
  const [prices, setPrices] = useState({});
  const [error, setError] = useState(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');

  useEffect(() => {
    async function loadData() {
      if (!branchId) {
        setLoading(false);
        return;
      }
      try {
        const [customersRes, productsRes, warehousesRes, empStockRes] = await Promise.all([
          apiClient.get('/api/customers'),
          apiClient.get(`/api/branches/${branchId}/products`),
          apiClient.get('/api/warehouses'),
          employee?.id
            ? apiClient.get(`/api/employee-stocks/by-employee/${employee.id}`)
            : Promise.resolve({ data: { data: [] } }),
        ]);
        const nv = {};
        empStockRes.data.data.forEach((s) => { nv[s.product.id] = Number(s.quantity); });
        setNvStock(nv);
        setCustomers(customersRes.data.data.filter((c) => c.branch?.id === branchId));
        const prods = productsRes.data.data.map((a) => a.product);
        setProducts(prods);
        // He so quy doi DV ban -> DV goc (vd 1 Hop = 6 Goi): Kho NV luu theo DV goc, con nguoi dung
        // dat theo DV ban - can de hien ton theo ca 2 DV va chan bam "+" vuot so dang cam.
        const groupIds = [...new Set(prods.map((p) => p.uomGroup?.id).filter(Boolean))];
        const convRes = await Promise.all(
          groupIds.map((gid) =>
            apiClient.get(`/api/uom-groups/${gid}/conversions`).catch(() => ({ data: { data: [] } }))
          )
        );
        const factors = {};
        groupIds.forEach((gid, i) => {
          convRes[i].data.data.forEach((c) => { factors[`${gid}-${c.uom?.id}`] = Number(c.factor); });
        });
        setUomFactors(factors);
        const van = warehousesRes.data.data.find(
          (w) => w.branch?.id === branchId && w.warehouseType === 'VAN'
        );
        setVanWarehouseId(van?.id || null);
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [branchId]);

  async function lookupPrice(productId) {
    if (!customerId || !vanWarehouseId) return;
    try {
      const res = await apiClient.get('/api/price-lists/lookup', {
        params: { productId, customerId, warehouseId: vanWarehouseId, purpose: 'SALE', date: today() },
      });
      if (res.data.data != null) {
        setPrices((prev) => ({ ...prev, [productId]: res.data.data }));
      }
    } catch {
      // Khong tim duoc gia tu dong - de nguoi dung tu sua o man xem lai, khong chan.
    }
  }

  // So DV goc trong 1 DV ban cua san pham (1 neu DV ban = DV goc hoac khong co quy doi).
  function saleFactor(product) {
    // Co san pham chua gan Nhom quy doi (uomGroup = null) -> coi nhu 1:1, khong quy doi.
    const groupId = product?.uomGroup?.id;
    const saleId = product?.saleUom?.id;
    const baseId = product?.uomGroup?.baseUom?.id;
    if (!groupId || !saleId || saleId === baseId) return 1;
    return uomFactors[`${groupId}-${saleId}`] || 1;
  }

  function changeQty(productId, delta) {
    if (delta > 0) {
      const product = products.find((p) => p.id === productId);
      const factor = saleFactor(product);
      const stock = nvStock[productId] || 0;
      const nextBase = ((quantities[productId] || 0) + delta) * factor;
      if (nextBase > stock) {
        const base = product?.uomGroup?.baseUom?.name || '';
        const sale = product?.saleUom?.name || '';
        setError(
          `${product?.code}: Kho NV chỉ còn ${stock.toLocaleString('vi-VN')} ${base}` +
            (factor > 1 ? ` (1 ${sale} = ${factor} ${base}) - không đủ để bán thêm 1 ${sale}` : '')
        );
        return;
      }
    }
    setError(null);
    setQuantities((prev) => {
      const next = Math.max(0, (prev[productId] || 0) + delta);
      return { ...prev, [productId]: next };
    });
    if (!prices[productId]) lookupPrice(productId);
  }

  // uomId = don vi ban (saleUom) cua san pham - BAT BUOC gui kem (xem dalam.md 2026-11-04).
  const cartLines = Object.entries(quantities)
    .filter(([, qty]) => qty > 0)
    .map(([productId, qty]) => {
      const product = products.find((p) => p.id === Number(productId));
      return {
        productId: Number(productId),
        name: product?.name,
        quantity: qty,
        unitPrice: prices[productId] || 0,
        uomId: product?.saleUom?.id || null,
        uomName: product?.saleUom?.name || '',
        taxRatePercent: taxRateOf(product),
      };
    });
  const cartTotal = cartLines.reduce(
    (sum, l) => sum + computeLine(l.quantity, l.unitPrice, l.taxRatePercent).total,
    0
  );

  function handleGoToReview() {
    if (!customerId) {
      setError('Chọn khách hàng');
      return;
    }
    if (!vanWarehouseId) {
      setError('Chi nhánh chưa có Kho Van');
      return;
    }
    if (cartLines.length === 0) {
      setError('Chọn số lượng cho ít nhất 1 sản phẩm');
      return;
    }
    setError(null);
    router.push({
      pathname: '/vansale/review',
      params: {
        customerId: String(customerId),
        warehouseId: String(vanWarehouseId),
        items: JSON.stringify(cartLines),
      },
    });
  }

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const keyword = customerSearch.trim().toLowerCase();
  const filteredCustomers = keyword
    ? customers.filter((c) => (c.name || '').toLowerCase().includes(keyword))
    : customers;

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Khách hàng</Text>
      {/* Doi tu render het ~480 khach hang cung luc (khong ao hoa, lam dung/giat may that - nguoi
          dung bao "bam vao day no bi dung khong luot duoc") sang 1 nut mo Modal rieng, FlatList
          AO HOA + co o tim kiem - man chinh (san pham) khong con bi lam nang nua. */}
      <Pressable style={styles.customerPickerBtn} onPress={() => setCustomerModalOpen(true)}>
        <Text style={selectedCustomer ? styles.customerPickerText : styles.customerPickerPlaceholder}>
          {selectedCustomer ? selectedCustomer.name : 'Chọn khách hàng'}
        </Text>
        <Ionicons name="chevron-down" size={18} color="#666" />
      </Pressable>

      <Modal visible={customerModalOpen} animationType="slide" onRequestClose={() => setCustomerModalOpen(false)}>
        <SafeAreaView style={styles.modalContainer} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Chọn khách hàng</Text>
            <Pressable onPress={() => setCustomerModalOpen(false)}>
              <Ionicons name="close" size={24} color="#444" />
            </Pressable>
          </View>
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm theo tên khách hàng..."
            value={customerSearch}
            onChangeText={setCustomerSearch}
            autoFocus
          />
          <FlatList
            data={filteredCustomers}
            keyExtractor={(item) => String(item.id)}
            ListEmptyComponent={<Text style={styles.empty}>Không tìm thấy khách hàng.</Text>}
            renderItem={({ item }) => (
              <Pressable
                style={[styles.customerRow, customerId === item.id && styles.customerRowActive]}
                onPress={() => {
                  setCustomerId(item.id);
                  setCustomerModalOpen(false);
                  setCustomerSearch('');
                }}
              >
                <Text style={[styles.customerRowText, customerId === item.id && styles.customerRowTextActive]}>
                  {item.name}
                </Text>
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.label}>Sản phẩm</Text>
      <FlatList
        data={products}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => {
          const qty = quantities[item.id] || 0;
          const stock = nvStock[item.id] || 0;
          // Ton kho NV luu theo DV GOC cua nhom quy doi (vd Goi), co the khac DV ban (vd Hop).
          const baseUom = item.uomGroup?.baseUom?.name || '';
          const saleUom = item.saleUom?.name || '';
          const factor = saleFactor(item);
          // Quy doi ton Kho NV sang DUNG DV dang dat (DV ban): so nguyen DV ban dat duoc + phan le
          // DV goc con thua (vd 15 Goi, 1 Hop = 6 Goi -> "2 Hop (le 3 Goi)").
          const wholeSale = Math.floor(stock / factor);
          const remainderBase = Math.round((stock - wholeSale * factor) * 1000) / 1000;
          const stockLabel = factor > 1
            ? `${wholeSale.toLocaleString('vi-VN')} ${saleUom}` +
              (remainderBase > 0 ? ` (lẻ ${remainderBase.toLocaleString('vi-VN')} ${baseUom})` : '')
            : `${stock.toLocaleString('vi-VN')}${saleUom || baseUom ? ` ${saleUom || baseUom}` : ''}`;
          const canSell = wholeSale > 0 || (factor === 1 && stock > 0);
          return (
            <View style={styles.row}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowName} numberOfLines={2}>{item.name}</Text>
                <View style={styles.rowMeta}>
                  <Text style={styles.rowCode}>{item.code}</Text>
                  <View style={[styles.stockChip, canSell ? styles.stockChipOk : styles.stockChipEmpty]}>
                    <Ionicons name="cube-outline" size={11} color={canSell ? '#389e0d' : '#999'} />
                    <Text style={[styles.stockChipText, canSell ? styles.stockTextOk : styles.stockTextEmpty]}>
                      Tồn kho NV: {stockLabel}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={styles.stepperCol}>
              <View style={styles.stepper}>
                <Pressable style={styles.stepBtn} onPress={() => changeQty(item.id, -1)}>
                  <Text style={styles.stepBtnText}>−</Text>
                </Pressable>
                <Text style={[styles.stepValue, qty > 0 && styles.stepValueActive]}>{qty}</Text>
                <Pressable style={styles.stepBtn} onPress={() => changeQty(item.id, 1)}>
                  <Text style={styles.stepBtnText}>+</Text>
                </Pressable>
              </View>
              {saleUom ? <Text style={styles.stepUom}>{saleUom}{factor > 1 ? ` (${factor} ${baseUom})` : ''}</Text> : null}
              </View>
            </View>
          );
        }}
      />

      {cartLines.length > 0 ? (
        <Pressable style={styles.cartBar} onPress={handleGoToReview}>
          <Text style={styles.cartBarText}>Giỏ hàng: {cartLines.length} sản phẩm</Text>
          <Text style={styles.cartBarText}>{cartTotal.toLocaleString('vi-VN')} đ →</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', padding: 16 },
  label: { fontSize: 13, fontWeight: '600', color: '#444', marginBottom: 6, marginTop: 6 },
  stepperCol: { alignItems: 'center' },
  stepUom: { fontSize: 11, color: '#8c8c8c', marginTop: 3 },
  customerPickerBtn: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, marginBottom: 8,
  },
  customerPickerText: { fontSize: 14, color: '#111', fontWeight: '600' },
  customerPickerPlaceholder: { fontSize: 14, color: '#999' },
  modalContainer: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  searchInput: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 10, marginBottom: 8 },
  customerRow: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#eee' },
  customerRowActive: { backgroundColor: '#e6f4ff' },
  customerRowText: { fontSize: 14, color: '#111' },
  customerRowTextActive: { fontWeight: '700', color: '#1677ff' },
  empty: { color: '#999', marginTop: 24, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  rowInfo: { flex: 1, marginRight: 8 },
  rowName: { fontSize: 13, color: '#111' },
  rowMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  rowCode: { fontSize: 11, color: '#888' },
  stockChip: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2,
  },
  stockChipOk: { backgroundColor: '#f6ffed' },
  stockChipEmpty: { backgroundColor: '#f5f5f5' },
  stockChipText: { fontSize: 11, fontWeight: '600' },
  stockTextOk: { color: '#389e0d' },
  stockTextEmpty: { color: '#999' },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#f0f0f0', alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 18, fontWeight: '700', color: '#1677ff' },
  stepValue: { width: 36, textAlign: 'center', fontSize: 15 },
  stepValueActive: { fontWeight: '700', color: '#1677ff' },
  cartBar: {
    position: 'absolute', left: 16, right: 16, bottom: 16,
    backgroundColor: '#d4380d', borderRadius: 10, padding: 14,
    flexDirection: 'row', justifyContent: 'space-between',
  },
  cartBarText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  error: { color: '#d4380d', marginVertical: 4, textAlign: 'center' },
});
