package com.erpqlkho.backend.inventory.service;

import com.erpqlkho.backend.category.product.entity.Product;
import com.erpqlkho.backend.category.product.repository.ProductRepository;
import com.erpqlkho.backend.category.uom.entity.Uom;
import com.erpqlkho.backend.category.uom.repository.UomRepository;
import com.erpqlkho.backend.category.uomgroup.entity.UomConversion;
import com.erpqlkho.backend.category.uomgroup.entity.UomGroup;
import com.erpqlkho.backend.category.uomgroup.repository.UomConversionRepository;
import com.erpqlkho.backend.category.uomgroup.service.UomConversionService;
import com.erpqlkho.backend.category.warehouse.entity.Warehouse;
import com.erpqlkho.backend.category.warehouse.repository.WarehouseRepository;
import com.erpqlkho.backend.common.exception.ApiException;
import com.erpqlkho.backend.inventory.dto.GoodsIssueDto;
import com.erpqlkho.backend.inventory.entity.GoodsIssue;
import com.erpqlkho.backend.inventory.entity.GoodsIssueItem;
import com.erpqlkho.backend.inventory.entity.Stock;
import com.erpqlkho.backend.inventory.entity.StockTransaction;
import com.erpqlkho.backend.inventory.repository.GoodsIssueRepository;
import com.erpqlkho.backend.inventory.repository.StockRepository;
import com.erpqlkho.backend.inventory.repository.StockTransactionRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class GoodsIssueServiceTest {
    private final GoodsIssueRepository issues = mock(GoodsIssueRepository.class);
    private final WarehouseRepository warehouses = mock(WarehouseRepository.class);
    private final ProductRepository products = mock(ProductRepository.class);
    private final UomRepository units = mock(UomRepository.class);
    private final UomConversionRepository conversions = mock(UomConversionRepository.class);
    private final StockRepository stock = mock(StockRepository.class);
    private final StockTransactionRepository transactions = mock(StockTransactionRepository.class);
    private final StockService stockService = new StockService(stock, transactions, mock(StockAlertService.class), null);
    private final GoodsIssueService service = new GoodsIssueService(issues, warehouses, products, null,
            stockService, new UomConversionService(units, conversions), null, null);

    @Test
    void subtractsConvertedQuantityFromTheSelectedWarehouseAndOnlyConfirmsOnce() {
        Product product = product();
        Warehouse originalWarehouse = warehouse(5L);
        Warehouse selectedWarehouse = warehouse(7L);
        GoodsIssue issue = draft(originalWarehouse);
        Stock selectedStock = stockFor(selectedWarehouse, product, "40");
        when(stock.findWithLockByProductIdAndWarehouseId(product.getId(), selectedWarehouse.getId()))
                .thenReturn(Optional.of(selectedStock));
        when(warehouses.findById(selectedWarehouse.getId())).thenReturn(Optional.of(selectedWarehouse));
        when(products.findById(product.getId())).thenReturn(Optional.of(product));

        Uom carton = new Uom();
        carton.setId(2L);
        UomConversion conversion = new UomConversion();
        conversion.setFactor(BigDecimal.TEN);
        when(units.findById(2L)).thenReturn(Optional.of(carton));
        when(conversions.findByUomGroupIdAndUomId(1L, 2L)).thenReturn(Optional.of(conversion));
        GoodsIssueDto.ItemDto line = new GoodsIssueDto.ItemDto();
        line.setProductId(product.getId());
        line.setUomId(carton.getId());
        line.setQuantity(new BigDecimal("2"));
        GoodsIssueDto request = new GoodsIssueDto();
        request.setWarehouseId(selectedWarehouse.getId());
        request.setItems(List.of(line));

        service.update(issue.getId(), request);
        assertThat(issue.getItems()).singleElement().satisfies(item -> {
            assertThat(item.getUom()).isSameAs(carton);
            assertThat(item.getQuantity()).isEqualByComparingTo("2");
            assertThat(item.getBaseQuantity()).isEqualByComparingTo("20");
        });
        service.confirm(issue.getId());
        assertThat(selectedStock.getQuantity()).isEqualByComparingTo("20");
        assertThat(issue.getStatus()).isEqualTo("CLOSED");
        assertThatThrownBy(() -> service.confirm(issue.getId())).isInstanceOf(ApiException.class);

        ArgumentCaptor<StockTransaction> posted = ArgumentCaptor.forClass(StockTransaction.class);
        verify(transactions).save(posted.capture());
        assertThat(posted.getValue().getWarehouse()).isSameAs(selectedWarehouse);
        assertThat(posted.getValue().getQuantity()).isEqualByComparingTo("20");
    }

    @Test
    void usesTheStoredQuantityForLegacyLinesAndRejectsInsufficientStock() {
        Product product = product();
        Warehouse selectedWarehouse = warehouse(7L);
        GoodsIssue issue = draft(selectedWarehouse);
        GoodsIssueItem item = new GoodsIssueItem();
        item.setProduct(product);
        item.setQuantity(new BigDecimal("5"));
        issue.getItems().add(item);
        Stock selectedStock = stockFor(selectedWarehouse, product, "4");
        when(stock.findWithLockByProductIdAndWarehouseId(product.getId(), selectedWarehouse.getId()))
                .thenReturn(Optional.of(selectedStock));

        assertThatThrownBy(() -> service.confirm(issue.getId())).isInstanceOf(ApiException.class);
        assertThat(issue.getStatus()).isEqualTo("DRAFT");
        assertThat(selectedStock.getQuantity()).isEqualByComparingTo("4");
        verifyNoInteractions(transactions);
    }

    private GoodsIssue draft(Warehouse warehouse) {
        GoodsIssue issue = new GoodsIssue();
        issue.setId(11L);
        issue.setWarehouse(warehouse);
        when(issues.findLockedById(issue.getId())).thenReturn(Optional.of(issue));
        return issue;
    }

    private Product product() {
        UomGroup group = new UomGroup();
        group.setId(1L);
        Product product = new Product();
        product.setId(6L);
        product.setUomGroup(group);
        return product;
    }

    private Warehouse warehouse(Long id) {
        Warehouse warehouse = new Warehouse();
        warehouse.setId(id);
        return warehouse;
    }

    private Stock stockFor(Warehouse warehouse, Product product, String quantity) {
        Stock row = new Stock();
        row.setWarehouse(warehouse);
        row.setProduct(product);
        row.setQuantity(new BigDecimal(quantity));
        return row;
    }
}
