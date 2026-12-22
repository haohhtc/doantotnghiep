package com.erpqlkho.backend.mdmimport;

import com.erpqlkho.backend.category.supplier.dto.SupplierDto;
import com.erpqlkho.backend.category.supplier.repository.SupplierRepository;
import com.erpqlkho.backend.category.supplier.service.SupplierService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
@RequiredArgsConstructor
public class SupplierImporter extends AbstractImporter {

    private final SupplierRepository supplierRepository;
    private final SupplierService supplierService;

    @Override public String key() { return "suppliers"; }
    @Override public String label() { return "Nhà cung cấp"; }
    @Override public String description() { return "Danh sách nhà cung cấp hàng hóa."; }
    @Override public int order() { return 10; }

    @Override
    public List<Column> columns() {
        return List.of(
                new Column("code", "Mã nhà cung cấp", true, "Duy nhất, tối đa 50 ký tự", "NCC001"),
                new Column("name", "Tên nhà cung cấp", true, "Tối đa 255 ký tự", "Công ty TNHH ABC"),
                new Column("foreignName", "Tên nước ngoài", false, "Không bắt buộc", "ABC Co., Ltd"),
                new Column("contactPerson", "Người liên hệ", false, "Không bắt buộc", "Nguyễn Văn A"),
                new Column("phone", "Điện thoại", false, "Nhập dạng văn bản để giữ số 0 đầu", "0901234567"),
                new Column("email", "Email", false, "Đúng định dạng email", "lienhe@abc.vn"),
                new Column("address", "Địa chỉ", false, "Không bắt buộc", "12 Lê Lợi, Quận 1"));
    }

    @Override
    public Prepared prepare(List<ImportRow> rows) {
        Ctx ctx = new Ctx();
        List<Object> items = new ArrayList<>();
        for (ImportRow r : rows) {
            ctx.row = r.number();
            int before = ctx.errors.size();
            requireText(ctx, r, "code", "Mã nhà cung cấp", 50);
            requireText(ctx, r, "name", "Tên nhà cung cấp", 255);
            checkLen(ctx, r.get("phone"), "Điện thoại", 30);
            checkEmail(ctx, r.get("email"), "Email");
            checkDuplicateInFile(ctx, r.get("code"), "Mã nhà cung cấp");
            if (!r.get("code").isEmpty() && supplierRepository.existsByCode(r.get("code"))) {
                ctx.error("Mã nhà cung cấp", "Mã đã tồn tại trong hệ thống: " + r.get("code"));
            }
            if (ctx.errors.size() == before) {
                SupplierDto d = new SupplierDto();
                d.setCode(r.get("code"));
                d.setName(r.get("name"));
                d.setForeignName(blankToNull(r.get("foreignName")));
                d.setContactPerson(blankToNull(r.get("contactPerson")));
                d.setPhone(blankToNull(r.get("phone")));
                d.setEmail(blankToNull(r.get("email")));
                d.setAddress(blankToNull(r.get("address")));
                items.add(d);
            }
        }
        return new Prepared(items, ctx.errors);
    }

    @Override
    public void persist(List<Object> items) {
        for (Object o : items) supplierService.create((SupplierDto) o);
    }

    @Override
    public List<RefRow> references() {
        return List.of();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s;
    }
}
