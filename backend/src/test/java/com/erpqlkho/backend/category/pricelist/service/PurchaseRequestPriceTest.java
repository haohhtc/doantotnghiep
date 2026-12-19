package com.erpqlkho.backend.category.pricelist.service;

import com.erpqlkho.backend.category.branch.entity.Branch;
import com.erpqlkho.backend.category.pricelist.entity.PriceList;
import com.erpqlkho.backend.category.pricelist.entity.PriceListItem;
import com.erpqlkho.backend.category.pricelist.repository.PriceListItemRepository;
import com.erpqlkho.backend.category.product.entity.Product;
import com.erpqlkho.backend.category.product.repository.ProductRepository;
import com.erpqlkho.backend.category.uom.entity.Uom;
import com.erpqlkho.backend.category.uom.repository.UomRepository;
import com.erpqlkho.backend.category.uomgroup.entity.UomConversion;
import com.erpqlkho.backend.category.uomgroup.entity.UomGroup;
import com.erpqlkho.backend.category.uomgroup.repository.UomConversionRepository;
import com.erpqlkho.backend.category.warehouse.entity.Warehouse;
import com.erpqlkho.backend.category.warehouse.repository.WarehouseRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PurchaseRequestPriceTest {
    private static final LocalDate DATE = LocalDate.of(2026, 12, 8);

    private final PriceListItemRepository items = mock(PriceListItemRepository.class);
    private final ProductRepository products = mock(ProductRepository.class);
    private final UomRepository uoms = mock(UomRepository.class);
    private final WarehouseRepository warehouses = mock(WarehouseRepository.class);
    private final UomConversionRepository conversions = mock(UomConversionRepository.class);
    private final PriceListService service = new PriceListService(null, items, products, uoms,
            null, warehouses, null, null, conversions);
    private final Uom each = new Uom();
    private final Uom carton = new Uom();
    private final PriceList purchaseList = new PriceList();

    @BeforeEach
    void configureProduct() {
        each.setId(1L);
        carton.setId(2L);
        purchaseList.setId(10L);
        purchaseList.setType("PURCHASE");

        UomGroup group = new UomGroup();
        group.setId(5L);
        group.setBaseUom(each);
        UomConversion conversion = new UomConversion();
        conversion.setUom(carton);
        conversion.setFactor(BigDecimal.TEN);

        Product product = new Product();
        product.setId(1L);
        product.setUomGroup(group);
        product.setPurchaseUom(each);
        when(products.findById(1L)).thenReturn(Optional.of(product));
        when(warehouses.findById(1L)).thenReturn(Optional.of(new Warehouse()));
        when(uoms.findById(2L)).thenReturn(Optional.of(carton));
        when(conversions.findByUomGroupId(5L)).thenReturn(List.of(conversion));
    }

    @Test
    void convertsEachPriceToCartonWithoutABranchPriceList() {
        configurePrices(price(1L, each, "2000"));
        assertThat(service.lookupPrice(1L, null, 1L, "PURCHASE", 2L, DATE))
                .isEqualByComparingTo("20000");
    }

    @Test
    void convertsCartonPriceToDefaultPurchaseUnit() {
        configurePrices(price(1L, carton, "20000"));
        assertThat(service.lookupPrice(1L, null, 1L, "PURCHASE", null, DATE))
                .isEqualByComparingTo("2000");
    }

    @Test
    void usesEffectiveExplicitCartonPriceBeforeConverting() {
        PriceListItem expired = price(1L, carton, "10000");
        expired.setStartDate(DATE.minusDays(10));
        expired.setEndDate(DATE.minusDays(1));
        configurePrices(expired, price(2L, each, "2000"), price(3L, carton, "19000"));
        assertThat(service.lookupPrice(1L, null, 1L, "PURCHASE", 2L, DATE))
                .isEqualByComparingTo("19000");
    }

    @Test
    void prefersPurchasePriceFromSelectedWarehousesBranch() {
        PriceList branchList = new PriceList();
        branchList.setId(11L);
        branchList.setType("PURCHASE");
        Branch branch = new Branch();
        branch.setPriceList(branchList);
        Warehouse warehouse = new Warehouse();
        warehouse.setBranch(branch);
        when(warehouses.findById(1L)).thenReturn(Optional.of(warehouse));

        PriceListItem branchPrice = price(2L, each, "1800");
        branchPrice.setPriceList(branchList);
        configurePrices(price(1L, carton, "20000"), branchPrice);
        assertThat(service.lookupPrice(1L, null, 1L, "PURCHASE", 2L, DATE))
                .isEqualByComparingTo("18000");
    }

    private void configurePrices(PriceListItem... prices) {
        when(items.findByProductIdAndPriceListTypeAndPriceListActiveTrue(1L, "PURCHASE"))
                .thenReturn(List.of(prices));
    }

    private PriceListItem price(Long id, Uom uom, String amount) {
        PriceListItem price = new PriceListItem();
        price.setId(id);
        price.setPriceList(purchaseList);
        price.setUom(uom);
        price.setStartDate(DATE);
        price.setPrice(new BigDecimal(amount));
        return price;
    }
}
