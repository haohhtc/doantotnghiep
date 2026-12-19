import { useRef, useState } from 'react';
import { fetchUomOptions } from '../utils/uom';

export default function useWarehouseDocumentUom(detailForm, mode) {
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);

  function reset() {
    request.current++;
    setOptions([]);
    setLoading(false);
    setError('');
  }

  async function selectProduct(product) {
    reset();
    const currentRequest = request.current;
    detailForm.setFieldValue('uomId', undefined);
    setLoading(true);

    try {
      let available = await fetchUomOptions(product);
      if (currentRequest !== request.current) return;
      const base = product?.uomGroup?.baseUom;
      const preferred = mode === 'issue' ? base : product?.purchaseUom;
      const fallback = base || preferred || product?.inventoryUom || product?.saleUom || product?.purchaseUom;
      if (fallback && !available.some((option) => option.value === fallback.id)) {
        available = [...available, { value: fallback.id, label: fallback.name }];
      }
      const selectedId = available.find((option) => option.value === preferred?.id)?.value
        ?? fallback?.id ?? available[0]?.value;
      setOptions(available);
      detailForm.setFieldValue('uomId', selectedId);
      return { uomId: selectedId };
    } catch (err) {
      if (currentRequest === request.current) {
        setError(err.response?.data?.message || 'Không tải được đơn vị tính của sản phẩm');
      }
    } finally {
      if (currentRequest === request.current) setLoading(false);
    }
  }

  return { options, loading, error, reset, selectProduct };
}
