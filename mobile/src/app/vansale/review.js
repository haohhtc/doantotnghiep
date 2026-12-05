import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useSession } from '../../ctx/SessionContext';
import { apiClient, errorMessage } from '../../api/client';
import { todayLocal } from '../../utils/date';
import { computeLine } from '../../utils/pricing';

const today = todayLocal;

// Buoc 2: Xem lai & Xac nhan don Van Sale truoc khi gui (giong preorder/review.js).
export default function ReviewVanSale() {
  const params = useLocalSearchParams();
  const { session } = useSession();
  const employee = session?.employee;

  const items = JSON.parse(params.items || '[]');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const lineTotals = items.map((l) => computeLine(l.quantity, l.unitPrice, l.taxRatePercent));
  const subtotal = lineTotals.reduce((sum, l) => sum + l.subtotal, 0);
  const totalTax = lineTotals.reduce((sum, l) => sum + l.tax, 0);
  const total = subtotal + totalTax;

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      await apiClient.post('/api/sales-orders', {
        docDate: today(),
        customerId: Number(params.customerId),
        warehouseId: Number(params.warehouseId),
        orderType: 'STANDARD',
        salesmanId: employee.id,
        remarks: remarks || null,
        details: items.map((l) => ({ productId: l.productId, quantity: l.quantity, unitPrice: l.unitPrice, uomId: l.uomId })),
      });
      // Xem comment cung cho trong preorder/review.js - dismissAll() chi ve lai man "new" (dau
      // Stack "vansale"), dismissTo('/orders') moi thoat han ve tab Don hang, thay duoc don vua tao.
      router.dismissTo('/orders');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.sectionTitle}>Sản phẩm ({items.length})</Text>
      {items.map((l, idx) => (
        <View key={l.productId} style={styles.row}>
          <Text style={styles.rowName} numberOfLines={2}>{l.name}</Text>
          <Text style={styles.rowQty}>{l.quantity}{l.uomName ? ` ${l.uomName}` : ''}</Text>
          <Text style={styles.rowPrice}>{l.unitPrice.toLocaleString('vi-VN')}</Text>
          <Text style={styles.rowTax}>{l.taxRatePercent || 0}%</Text>
          <Text style={styles.rowTotal}>{lineTotals[idx].total.toLocaleString('vi-VN')}</Text>
        </View>
      ))}

      <View style={styles.summaryBox}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Tiền hàng</Text>
          <Text style={styles.summaryValue}>{subtotal.toLocaleString('vi-VN')} đ</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Tiền thuế</Text>
          <Text style={styles.summaryValue}>{totalTax.toLocaleString('vi-VN')} đ</Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Tổng cộng</Text>
          <Text style={styles.totalValue}>{total.toLocaleString('vi-VN')} đ</Text>
        </View>
      </View>

      <Text style={styles.label}>Ghi chú đơn hàng</Text>
      <TextInput
        style={[styles.input, styles.noteInput]}
        placeholder="Điền ghi chú (không bắt buộc)"
        value={remarks}
        onChangeText={setRemarks}
        multiline
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
        {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Hoàn tất & Xuất hóa đơn</Text>}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', padding: 16 },
  sectionTitle: { fontSize: 14, fontWeight: '700', marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  rowName: { flex: 1, fontSize: 12, marginRight: 4 },
  rowQty: { width: 52, fontSize: 12, textAlign: 'center' },
  rowPrice: { width: 64, fontSize: 12, textAlign: 'right' },
  rowTax: { width: 40, fontSize: 12, textAlign: 'right', color: '#999' },
  rowTotal: { width: 72, fontSize: 12, fontWeight: '700', textAlign: 'right', color: '#d4380d' },
  summaryBox: { marginTop: 4, marginBottom: 8 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  summaryLabel: { fontSize: 13, color: '#666' },
  summaryValue: { fontSize: 13, color: '#666' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderTopWidth: 2, borderTopColor: '#d4380d', marginTop: 4 },
  totalLabel: { fontSize: 14, fontWeight: '700' },
  totalValue: { fontSize: 16, fontWeight: '700', color: '#d4380d' },
  label: { fontSize: 13, fontWeight: '600', color: '#444', marginBottom: 6, marginTop: 10 },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 10 },
  noteInput: { minHeight: 70, textAlignVertical: 'top' },
  submitBtn: { backgroundColor: '#d4380d', borderRadius: 8, padding: 14, alignItems: 'center', marginVertical: 16 },
  submitText: { color: '#fff', fontWeight: '700' },
  error: { color: '#d4380d', marginVertical: 8, textAlign: 'center' },
});
