package com.erpqlkho.backend.mdmimport;

import com.erpqlkho.backend.category.branch.repository.BranchRepository;
import com.erpqlkho.backend.category.product.dto.ItemBranchDto;
import com.erpqlkho.backend.category.product.dto.ProductDto;
import com.erpqlkho.backend.category.product.entity.Product;
import com.erpqlkho.backend.category.product.repository.ProductRepository;
import com.erpqlkho.backend.category.product.service.ProductService;
import com.erpqlkho.backend.category.productcategory.repository.ProductCategoryRepository;
import com.erpqlkho.backend.category.taxgroup.repository.TaxGroupRepository;
import com.erpqlkho.backend.category.uom.repository.UomRepository;
import com.erpqlkho.backend.category.uomgroup.repository.UomGroupRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class ProductImporter extends AbstractImporter {

    private final ProductRepository productRepository;
    private final ProductService productService;
    private final ProductCategoryRepository categoryRepository;
    private final UomRepository uomRepository;
    private final UomGroupRepository uomGroupRepository;
    private final TaxGroupRepository taxGroupRepository;
    private final BranchRepository branchRepository;

    /** Sản phẩm kèm danh sách chi nhánh áp dụng (id) sau khi tạo. */
    private record Item(ProductDto dto, List<Long> branchIds) {
    }

    @Override public String key() { return "products"; }
    @Override public String label() { return "Sản phẩm"; }
    @Override public String description() { return "Danh mục sản phẩm, đơn vị tính, thuế và chi nhánh áp dụng."; }
    @Override public int order() { return 20; }

    @Override
    public List<Column> columns() {
        return List.of(
                new Column("code", "Mã sản phẩm", true, "Duy nhất, tối đa 50 ký tự", "SP001"),
                new Column("name", "Tên sản phẩm", true, "Tối đa 255 ký tự", "Mì Hảo Hảo tôm chua cay"),
                new Column("foreignName", "Tên nước ngoài", false, "Không bắt buộc", "Hao Hao Noodles"),
                new Column("category", "Mã nhóm sản phẩm", true, "Mã trong sheet Mã tham chiếu, loại Nhóm sản phẩm", "MI"),
                new Column("uomGroup", "Mã nhóm đơn vị tính", false, "Mã trong sheet Mã tham chiếu, loại Nhóm ĐVT", "NHOM-GOI-THUNG"),
                new Column("purchaseUom", "ĐVT mua", false, "Mã đơn vị tính", "THUNG"),
                new Column("saleUom", "ĐVT bán", false, "Mã đơn vị tính", "GOI"),
                new Column("inventoryUom", "ĐVT kho", false, "Mã đơn vị tính", "GOI"),
                new Column("purchaseTax", "Thuế mua", false, "Mã nhóm thuế", "VAT8"),
                new Column("saleTax", "Thuế bán", false, "Mã nhóm thuế", "VAT8"),
                new Column("inventoryTax", "Thuế kho", false, "Mã nhóm thuế", "VAT8"),
                new Column("branches", "Chi nhánh áp dụng", false, "Mã chi nhánh, nhiều chi nhánh cách nhau dấu chấm phẩy", "CN-HCM;CN-HN"),
                new Column("description", "Mô tả", false, "Không bắt buộc", ""));
    }

    @Override
    public Prepared prepare(List<ImportRow> rows) {
        Ctx ctx = new Ctx();
        Map<String, Long> cats = new HashMap<>();
        categoryRepository.findAll().forEach(c -> cats.put(upper(c.getCode()), c.getId()));
        Map<String, Long> groups = new HashMap<>();
        uomGroupRepository.findAll().forEach(c -> groups.put(upper(c.getCode()), c.getId()));
        Map<String, Long> uoms = new HashMap<>();
        uomRepository.findAll().forEach(c -> uoms.put(upper(c.getCode()), c.getId()));
        Map<String, Long> taxes = new HashMap<>();
        taxGroupRepository.findAll().forEach(c -> taxes.put(upper(c.getCode()), c.getId()));
        Map<String, Long> branches = new HashMap<>();
        branchRepository.findAll().forEach(c -> branches.put(upper(c.getCode()), c.getId()));

        List<Object> items = new ArrayList<>();
        for (ImportRow r : rows) {
            ctx.row = r.number();
            int before = ctx.errors.size();
            requireText(ctx, r, "code", "Mã sản phẩm", 50);
            requireText(ctx, r, "name", "Tên sản phẩm", 255);
            checkDuplicateInFile(ctx, r.get("code"), "Mã sản phẩm");
            if (!r.get("code").isEmpty() && productRepository.existsByCode(r.get("code"))) {
                ctx.error("Mã sản phẩm", "Mã đã tồn tại trong hệ thống: " + r.get("code"));
            }
            Long categoryId = lookup(ctx, cats, r.get("category"), "Mã nhóm sản phẩm", true);
            Long groupId = lookup(ctx, groups, r.get("uomGroup"), "Mã nhóm đơn vị tính", false);
            Long pUom = lookup(ctx, uoms, r.get("purchaseUom"), "ĐVT mua", false);
            Long sUom = lookup(ctx, uoms, r.get("saleUom"), "ĐVT bán", false);
            Long iUom = lookup(ctx, uoms, r.get("inventoryUom"), "ĐVT kho", false);
            Long pTax = lookup(ctx, taxes, r.get("purchaseTax"), "Thuế mua", false);
            Long sTax = lookup(ctx, taxes, r.get("saleTax"), "Thuế bán", false);
            Long iTax = lookup(ctx, taxes, r.get("inventoryTax"), "Thuế kho", false);
            List<Long> branchIds = new ArrayList<>();
            if (!r.get("branches").isEmpty()) {
                for (String code : r.get("branches").split("[;,]")) {
                    if (code.isBlank()) continue;
                    Long id = lookup(ctx, branches, code.trim(), "Chi nhánh áp dụng", false);
                    if (id != null && !branchIds.contains(id)) branchIds.add(id);
                }
            }
            if (ctx.errors.size() == before) {
                ProductDto d = new ProductDto();
                d.setCode(r.get("code"));
                d.setName(r.get("name"));
                d.setForeignName(r.get("foreignName").isEmpty() ? null : r.get("foreignName"));
                d.setDescription(r.get("description").isEmpty() ? null : r.get("description"));
                d.setCategoryId(categoryId);
                d.setUomGroupId(groupId);
                d.setPurchaseUomId(pUom);
                d.setSaleUomId(sUom);
                d.setInventoryUomId(iUom);
                d.setPurchaseTaxGroupId(pTax);
                d.setSaleTaxGroupId(sTax);
                d.setInventoryTaxGroupId(iTax);
                items.add(new Item(d, branchIds));
            }
        }
        return new Prepared(items, ctx.errors);
    }

    @Override
    public void persist(List<Object> items) {
        for (Object o : items) {
            Item it = (Item) o;
            Product p = productService.create(it.dto());
            for (Long branchId : it.branchIds()) {
                ItemBranchDto b = new ItemBranchDto();
                b.setBranchId(branchId);
                productService.assignBranch(p.getId(), b);
            }
        }
    }

    @Override
    public List<RefRow> references() {
        List<RefRow> out = new ArrayList<>();
        categoryRepository.findAll().forEach(c -> out.add(new RefRow("Nhóm sản phẩm", c.getCode(), c.getName())));
        uomGroupRepository.findAll().forEach(c -> out.add(new RefRow("Nhóm ĐVT", c.getCode(), c.getName())));
        uomRepository.findAll().forEach(c -> out.add(new RefRow("Đơn vị tính", c.getCode(), c.getName())));
        taxGroupRepository.findAll().forEach(c -> out.add(new RefRow("Nhóm thuế", c.getCode(), c.getName())));
        branchRepository.findAll().forEach(c -> out.add(new RefRow("Chi nhánh", c.getCode(), c.getName())));
        return out;
    }
}
