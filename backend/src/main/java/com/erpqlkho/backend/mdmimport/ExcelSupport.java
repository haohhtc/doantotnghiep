package com.erpqlkho.backend.mdmimport;

import com.erpqlkho.backend.common.exception.ApiException;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Doc tep Excel nguoi dung tai len va tao tep mau (.xlsx). */
public final class ExcelSupport {

    public static final int MAX_ROWS = 5000;

    private ExcelSupport() {
    }

    /** Doc sheet dau tien. Dong khong rong dau tien la tieu de, cac dong sau la du lieu. */
    public static List<ImportRow> read(InputStream in, List<Column> columns) {
        try (Workbook wb = new XSSFWorkbook(in)) {
            Sheet sheet = wb.getSheetAt(0);
            DataFormatter fmt = new DataFormatter(new Locale("vi", "VN"));
            Row header = null;
            int headerIdx = -1;
            for (int i = sheet.getFirstRowNum(); i <= sheet.getLastRowNum(); i++) {
                Row r = sheet.getRow(i);
                if (r != null && !isBlank(r, fmt)) {
                    header = r;
                    headerIdx = i;
                    break;
                }
            }
            if (header == null) {
                throw new ApiException("Tệp Excel không có dữ liệu");
            }

            Map<Integer, String> colIndexToKey = new LinkedHashMap<>();
            List<String> unknown = new ArrayList<>();
            for (Cell c : header) {
                String text = normalize(fmt.formatCellValue(c));
                if (text.isEmpty()) continue;
                String key = null;
                for (Column col : columns) {
                    if (normalize(col.label()).equals(text) || normalize(col.key()).equals(text)) {
                        key = col.key();
                        break;
                    }
                }
                if (key == null) unknown.add(fmt.formatCellValue(c).trim());
                else colIndexToKey.put(c.getColumnIndex(), key);
            }
            if (!unknown.isEmpty()) {
                throw new ApiException("Tiêu đề cột không nhận diện được: " + String.join(", ", unknown)
                        + ". Hãy dùng tệp mẫu của hệ thống");
            }
            List<String> missing = new ArrayList<>();
            for (Column col : columns) {
                if (col.required() && !colIndexToKey.containsValue(col.key())) missing.add(col.label());
            }
            if (!missing.isEmpty()) {
                throw new ApiException("Thiếu cột bắt buộc: " + String.join(", ", missing));
            }

            List<ImportRow> rows = new ArrayList<>();
            for (int i = headerIdx + 1; i <= sheet.getLastRowNum(); i++) {
                Row r = sheet.getRow(i);
                if (r == null || isBlank(r, fmt)) continue;
                if (rows.size() >= MAX_ROWS) {
                    throw new ApiException("Tệp có quá " + MAX_ROWS + " dòng dữ liệu, hãy chia nhỏ tệp");
                }
                Map<String, String> cells = new LinkedHashMap<>();
                for (Map.Entry<Integer, String> e : colIndexToKey.entrySet()) {
                    Cell c = r.getCell(e.getKey());
                    cells.put(e.getValue(), c == null ? "" : fmt.formatCellValue(c).trim());
                }
                rows.add(new ImportRow(i + 1, cells));
            }
            if (rows.isEmpty()) {
                throw new ApiException("Tệp chỉ có dòng tiêu đề, chưa có dữ liệu để nhập");
            }
            return rows;
        } catch (IOException | RuntimeException e) {
            if (e instanceof ApiException ae) throw ae;
            throw new ApiException("Không đọc được tệp. Hãy dùng định dạng .xlsx (Excel 2007 trở lên)");
        }
    }

    private static boolean isBlank(Row r, DataFormatter fmt) {
        for (Cell c : r) {
            if (!fmt.formatCellValue(c).trim().isEmpty()) return false;
        }
        return true;
    }

    /** Bo dau * va khoang trang thua, ve chu thuong de so khop tieu de cot. */
    private static String normalize(String s) {
        return s == null ? "" : s.replace("*", "").trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    /** Tep mau: sheet du lieu (chi co tieu de), sheet huong dan va sheet ma tham chieu. */
    public static byte[] template(MdmImporter importer) {
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Font bold = wb.createFont();
            bold.setBold(true);
            CellStyle head = wb.createCellStyle();
            head.setFont(bold);
            head.setFillForegroundColor(IndexedColors.PALE_BLUE.getIndex());
            head.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            CellStyle headReq = wb.createCellStyle();
            headReq.cloneStyleFrom(head);
            headReq.setFillForegroundColor(IndexedColors.LIGHT_YELLOW.getIndex());
            CellStyle text = wb.createCellStyle();
            text.setDataFormat(wb.createDataFormat().getFormat("@"));

            List<Column> cols = importer.columns();
            Sheet data = wb.createSheet("Dữ liệu");
            Row h = data.createRow(0);
            for (int i = 0; i < cols.size(); i++) {
                Column c = cols.get(i);
                Cell cell = h.createCell(i);
                cell.setCellValue(c.required() ? c.label() + " *" : c.label());
                cell.setCellStyle(c.required() ? headReq : head);
                data.setColumnWidth(i, Math.max(16, c.label().length() + 6) * 256);
                data.setDefaultColumnStyle(i, text);
            }
            data.createFreezePane(0, 1);

            Sheet guide = wb.createSheet("Hướng dẫn");
            Row g0 = guide.createRow(0);
            String[] gh = {"Cột", "Bắt buộc", "Ý nghĩa và quy tắc", "Ví dụ"};
            for (int i = 0; i < gh.length; i++) {
                Cell cell = g0.createCell(i);
                cell.setCellValue(gh[i]);
                cell.setCellStyle(head);
            }
            for (int i = 0; i < cols.size(); i++) {
                Column c = cols.get(i);
                Row r = guide.createRow(i + 1);
                r.createCell(0).setCellValue(c.label());
                r.createCell(1).setCellValue(c.required() ? "Có" : "Không");
                r.createCell(2).setCellValue(c.hint());
                r.createCell(3).setCellValue(c.example());
            }
            int n = cols.size() + 2;
            guide.createRow(n).createCell(0).setCellValue("Lưu ý chung");
            guide.createRow(n + 1).createCell(0).setCellValue(
                    "Nhập từ dòng 2 của sheet \"Dữ liệu\". Không đổi tên tiêu đề cột. Tối đa " + MAX_ROWS + " dòng mỗi tệp.");
            guide.createRow(n + 2).createCell(0).setCellValue(
                    "Hệ thống kiểm tra toàn bộ tệp trước. Chỉ khi không có dòng nào lỗi mới được ghi, nếu có lỗi sẽ không ghi dòng nào.");
            guide.createRow(n + 3).createCell(0).setCellValue(
                    "Các cột mã tham chiếu phải khớp với mã trong sheet \"Mã tham chiếu\". Nhập theo thứ tự: chi nhánh, đơn vị tính, nhóm sản phẩm, sản phẩm, khách hàng.");
            for (int i = 0; i < 4; i++) guide.setColumnWidth(i, (i == 2 ? 70 : 24) * 256);

            Sheet ref = wb.createSheet("Mã tham chiếu");
            Row r0 = ref.createRow(0);
            String[] rh = {"Loại", "Mã", "Tên"};
            for (int i = 0; i < rh.length; i++) {
                Cell cell = r0.createCell(i);
                cell.setCellValue(rh[i]);
                cell.setCellStyle(head);
            }
            int ri = 1;
            for (RefRow rr : importer.references()) {
                Row r = ref.createRow(ri++);
                r.createCell(0).setCellValue(rr.type());
                r.createCell(1).setCellValue(rr.code());
                r.createCell(2).setCellValue(rr.name());
            }
            ref.setColumnWidth(0, 22 * 256);
            ref.setColumnWidth(1, 22 * 256);
            ref.setColumnWidth(2, 44 * 256);

            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new ApiException("Không tạo được tệp mẫu");
        }
    }
}
