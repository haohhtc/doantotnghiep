export const vanSaleDetailColumns = [
  { title: 'Sản phẩm', key: 'product', render: (_, item) => item.product?.name },
  { title: 'Số lượng', dataIndex: 'quantity', key: 'quantity' },
  {
    title: 'ĐVT',
    key: 'uom',
    render: (_, item) => item.uom?.name
      || item.product?.uomGroup?.baseUom?.name
      || item.product?.inventoryUom?.name
      || '-',
  },
];
