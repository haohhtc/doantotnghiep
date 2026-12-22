package com.erpqlkho.backend.mdmimport;

import com.erpqlkho.backend.category.branch.repository.BranchRepository;
import com.erpqlkho.backend.category.customer.dto.CustomerDto;
import com.erpqlkho.backend.category.customer.repository.CustomerRepository;
import com.erpqlkho.backend.category.customer.service.CustomerService;
import com.erpqlkho.backend.category.customerchannel.repository.CustomerChannelRepository;
import com.erpqlkho.backend.category.pricelist.repository.PriceListRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class CustomerImporter extends AbstractImporter {

    private final CustomerRepository customerRepository;
    private final CustomerService customerService;
    private final BranchRepository branchRepository;
    private final CustomerChannelRepository channelRepository;
    private final PriceListRepository priceListRepository;

    @Override public String key() { return "customers"; }
    @Override public String label() { return "Khách hàng"; }
    @Override public String description() { return "Điểm bán và khách hàng, gắn với chi nhánh quản lý."; }
    @Override public int order() { return 30; }

    @Override
    public List<Column> columns() {
        return List.of(
                new Column("code", "Mã khách hàng", true, "Duy nhất, tối đa 50 ký tự", "KH001"),
                new Column("name", "Tên khách hàng", true, "Tối đa 255 ký tự", "Tạp hóa Minh Anh"),
                new Column("branch", "Mã chi nhánh", true, "Mã trong sheet Mã tham chiếu, loại Chi nhánh", "CN-HCM"),
                new Column("phone", "Điện thoại", false, "Nhập dạng văn bản để giữ số 0 đầu", "0901234567"),
                new Column("email", "Email", false, "Đúng định dạng email", ""),
                new Column("address", "Địa chỉ", false, "Không bắt buộc", "45 Nguyễn Trãi, Quận 5"),
                new Column("channel", "Mã kênh bán hàng", false, "Mã trong sheet Mã tham chiếu, loại Kênh", "GT"),
                new Column("priceList", "Mã bảng giá", false, "Mã trong sheet Mã tham chiếu, loại Bảng giá", "BG-BAN-LE"));
    }

    @Override
    public Prepared prepare(List<ImportRow> rows) {
        Ctx ctx = new Ctx();
        Map<String, Long> branches = new HashMap<>();
        branchRepository.findAll().forEach(c -> branches.put(upper(c.getCode()), c.getId()));
        Map<String, Long> channels = new HashMap<>();
        channelRepository.findAll().forEach(c -> channels.put(upper(c.getCode()), c.getId()));
        Map<String, Long> prices = new HashMap<>();
        priceListRepository.findAll().forEach(c -> prices.put(upper(c.getCode()), c.getId()));

        List<Object> items = new ArrayList<>();
        for (ImportRow r : rows) {
            ctx.row = r.number();
            int before = ctx.errors.size();
            requireText(ctx, r, "code", "Mã khách hàng", 50);
            requireText(ctx, r, "name", "Tên khách hàng", 255);
            checkLen(ctx, r.get("phone"), "Điện thoại", 30);
            checkEmail(ctx, r.get("email"), "Email");
            checkDuplicateInFile(ctx, r.get("code"), "Mã khách hàng");
            if (!r.get("code").isEmpty() && customerRepository.existsByCode(r.get("code"))) {
                ctx.error("Mã khách hàng", "Mã đã tồn tại trong hệ thống: " + r.get("code"));
            }
            Long branchId = lookup(ctx, branches, r.get("branch"), "Mã chi nhánh", true);
            Long channelId = lookup(ctx, channels, r.get("channel"), "Mã kênh bán hàng", false);
            Long priceId = lookup(ctx, prices, r.get("priceList"), "Mã bảng giá", false);
            if (ctx.errors.size() == before) {
                CustomerDto d = new CustomerDto();
                d.setCode(r.get("code"));
                d.setName(r.get("name"));
                d.setBranchId(branchId);
                d.setPhone(r.get("phone").isEmpty() ? null : r.get("phone"));
                d.setEmail(r.get("email").isEmpty() ? null : r.get("email"));
                d.setAddress(r.get("address").isEmpty() ? null : r.get("address"));
                d.setChannelId(channelId);
                d.setPriceListId(priceId);
                items.add(d);
            }
        }
        return new Prepared(items, ctx.errors);
    }

    @Override
    public void persist(List<Object> items) {
        for (Object o : items) customerService.create((CustomerDto) o);
    }

    @Override
    public List<RefRow> references() {
        List<RefRow> out = new ArrayList<>();
        branchRepository.findAll().forEach(c -> out.add(new RefRow("Chi nhánh", c.getCode(), c.getName())));
        channelRepository.findAll().forEach(c -> out.add(new RefRow("Kênh", c.getCode(), c.getName())));
        priceListRepository.findAll().forEach(c -> out.add(new RefRow("Bảng giá", c.getCode(), c.getName())));
        return out;
    }
}
