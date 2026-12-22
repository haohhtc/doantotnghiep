package com.erpqlkho.backend.mdmimport;

import com.erpqlkho.backend.common.exception.ApiException;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Nhap du lieu nen tu Excel: kiem tra toan bo tep truoc, chi ghi khi khong co loi (tat ca hoac khong). */
@Service
@RequiredArgsConstructor
public class MdmImportService {

    private static final Logger log = LoggerFactory.getLogger(MdmImportService.class);
    private static final int MAX_ERRORS_RETURNED = 200;

    private final List<MdmImporter> importerList;
    private final ImportBatchRepository batchRepository;
    private final PlatformTransactionManager txManager;

    private Map<String, MdmImporter> importers() {
        return importerList.stream().collect(Collectors.toMap(MdmImporter::key, Function.identity()));
    }

    public MdmImporter get(String key) {
        MdmImporter i = importers().get(key);
        if (i == null) throw ApiException.notFound("Không có loại dữ liệu nhập: " + key);
        return i;
    }

    public List<MdmImporter> list() {
        return importerList.stream().sorted(Comparator.comparingInt(MdmImporter::order)).toList();
    }

    public byte[] template(String key) {
        return ExcelSupport.template(get(key));
    }

    public List<ImportBatch> history() {
        return batchRepository.findTop50ByOrderByIdDesc();
    }

    /** Chi kiem tra, khong ghi du lieu. */
    public ImportResult validate(String key, MultipartFile file) {
        MdmImporter importer = get(key);
        List<List<ImportRow>> sheets = read(importer, file);
        int rows = sheets.stream().mapToInt(List::size).sum();
        Prepared p = importer.prepareSheets(sheets);
        return result(importer, file, rows, p, false, 0, null,
                p.errors().isEmpty() ? "Tệp hợp lệ, có thể nhập" : "Tệp có lỗi, chưa nhập dòng nào");
    }

    /** Kiem tra lai, neu khong co loi thi ghi tat ca trong mot giao dich. */
    public ImportResult commit(String key, MultipartFile file) {
        MdmImporter importer = get(key);
        List<List<ImportRow>> sheets = read(importer, file);
        int rows = sheets.stream().mapToInt(List::size).sum();
        Prepared p = importer.prepareSheets(sheets);
        if (!p.errors().isEmpty()) {
            Long id = logBatch(importer, file, rows, 0, p.errors().size(), "REJECTED",
                    "Có " + p.errors().size() + " lỗi, không ghi dòng nào");
            return result(importer, file, rows, p, false, 0, id, "Tệp có lỗi, chưa nhập dòng nào");
        }
        try {
            new TransactionTemplate(txManager).executeWithoutResult(s -> importer.persist(p.items()));
        } catch (RuntimeException e) {
            log.error("Nhap MDM {} that bai, da hoan tac", key, e);
            String msg = e instanceof ApiException ? e.getMessage() : "Lỗi hệ thống khi ghi dữ liệu";
            Long id = logBatch(importer, file, rows, 0, 0, "FAILED", msg);
            return new ImportResult(key, name(file), rows, p.items().size(), 0, List.of(), false, 0, id,
                    "Ghi dữ liệu thất bại và đã hoàn tác toàn bộ: " + msg);
        }
        Long id = logBatch(importer, file, rows, p.items().size(), 0, "SUCCESS", null);
        return result(importer, file, rows, p, true, p.items().size(), id,
                "Đã nhập " + p.items().size() + " dòng");
    }

    private List<List<ImportRow>> read(MdmImporter importer, MultipartFile file) {
        if (file == null || file.isEmpty()) throw new ApiException("Chưa chọn tệp Excel");
        String n = name(file).toLowerCase();
        if (!n.endsWith(".xlsx")) throw new ApiException("Chỉ nhận tệp .xlsx. Hãy tải tệp mẫu của hệ thống");
        try (InputStream in = file.getInputStream()) {
            return ExcelSupport.readSheets(in, importer.sheets());
        } catch (IOException e) {
            throw new ApiException("Không đọc được tệp tải lên");
        }
    }

    private ImportResult result(MdmImporter importer, MultipartFile file, int total, Prepared p,
                                boolean committed, int inserted, Long batchId, String message) {
        List<RowError> shown = p.errors().size() > MAX_ERRORS_RETURNED
                ? p.errors().subList(0, MAX_ERRORS_RETURNED) : p.errors();
        // So dong hop le = tong - so dong co loi (mot dong co the co nhieu loi)
        long badRows = p.errors().stream().map(e -> e.row() + "|" + (e.column() != null && e.column().contains(" › ") ? e.column().split(" › ")[0] : "")).distinct().count();
        return new ImportResult(importer.key(), name(file), total, (int) (total - badRows), p.errors().size(),
                shown, committed, inserted, batchId, message);
    }

    private Long logBatch(MdmImporter importer, MultipartFile file, int total, int ok, int errors,
                          String status, String message) {
        try {
            ImportBatch b = new ImportBatch();
            b.setImportType(importer.key());
            b.setFileName(name(file));
            b.setTotalRows(total);
            b.setSuccessRows(ok);
            b.setErrorCount(errors);
            b.setStatus(status);
            b.setMessage(message == null ? null : message.substring(0, Math.min(message.length(), 500)));
            Authentication a = SecurityContextHolder.getContext().getAuthentication();
            b.setCreatedBy(a == null ? null : a.getName());
            return batchRepository.save(b).getId();
        } catch (RuntimeException e) {
            log.warn("Khong ghi duoc nhat ky nhap MDM: {}", e.getMessage());
            return null;
        }
    }

    private static String name(MultipartFile f) {
        return f == null || f.getOriginalFilename() == null ? "" : f.getOriginalFilename();
    }
}
