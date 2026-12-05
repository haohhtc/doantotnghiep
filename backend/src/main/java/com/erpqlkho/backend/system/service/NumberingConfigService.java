package com.erpqlkho.backend.system.service;

import com.erpqlkho.backend.common.exception.ApiException;
import com.erpqlkho.backend.system.dto.NumberingConfigDto;
import com.erpqlkho.backend.system.entity.NumberingConfig;
import com.erpqlkho.backend.system.repository.NumberingConfigRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

// Noi DUY NHAT sinh so phieu cho moi loai chung tu (SALES_ORDER/GOODS_RECEIPT/GOODS_ISSUE/
// INVENTORY_TRANSFER/SALES_RETURN/PURCHASE_RETURN/INVOICE/STOCK_TAKE) - thay cho tung Service tu
// hardcode tien to + dem rieng le. Cac Service hien co van tu kiem tra trung so khi nguoi dung
// nhap tay so phieu (qua existsByDocNumber cua chinh entity do) - o day chi lo phan tu sinh.
// synchronized: demo/thesis scale (1 instance), tranh 2 request cung luc sinh trung 1 so - xem
// tonghop.md muc "Quan tri" (Numbering Configs).
@Service
@RequiredArgsConstructor
public class NumberingConfigService {

    private final NumberingConfigRepository numberingConfigRepository;

    public List<NumberingConfig> findAll() {
        return numberingConfigRepository.findAll();
    }

    // Cap so trong transaction RIENG (REQUIRES_NEW) + khoa dong cau hinh (FOR UPDATE), commit ngay khi
    // tra so. Truoc day chay CHUNG transaction voi viec tao chung tu: 2 request dong thoi (vd bam
    // "Chuyen thanh don hang" 2 lan) deu doc current_sequence cu chua commit -> cap trung 1 so ->
    // loi "Duplicate entry 'SO9988' for key sales_order.doc_number". synchronized khong cuu duoc vi
    // khoa nha ra TRUOC khi transaction ngoai commit. Chung tu tao that bai sau khi cap so chi de lai
    // 1 so bi nhay (chap nhan duoc, giong cac ERP pho bien), khong bao gio trung so.
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public String nextNumber(String docType) {
        NumberingConfig config = numberingConfigRepository.findByDocTypeForUpdate(docType)
                .orElseThrow(() -> new ApiException("Chua co cau hinh danh so cho loai chung tu: " + docType));
        config.setCurrentSequence(config.getCurrentSequence() + 1);
        config.setUpdatedAt(LocalDateTime.now());
        numberingConfigRepository.save(config);
        return config.getPrefix() + String.format("%04d", config.getCurrentSequence());
    }

    // Chi cho sua prefix - KHONG dung endpoint nay de sua current_sequence truc tiep (tranh
    // nhay so/trung so voi rang buoc UNIQUE doc_number cua tung bang).
    @Transactional
    public NumberingConfig updatePrefix(Long id, NumberingConfigDto dto) {
        NumberingConfig config = numberingConfigRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay cau hinh danh so id=" + id));
        config.setPrefix(dto.getPrefix());
        config.setUpdatedAt(LocalDateTime.now());
        return numberingConfigRepository.save(config);
    }
}
