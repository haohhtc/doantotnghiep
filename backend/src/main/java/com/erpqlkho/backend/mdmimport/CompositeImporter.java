package com.erpqlkho.backend.mdmimport;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Nhom du lieu co phan chi tiet (vd nhom hang + san pham trong nhom): mot tep nhieu sheet.
 * Sheet dau la nhom (cha), cac sheet sau la chi tiet tham chieu den ma nhom, ma nhom co the vua khai o sheet dau
 * hoac da co san trong he thong. Ghi cha truoc, chi tiet sau, tat ca trong mot giao dich.
 */
public class CompositeImporter implements MdmImporter {

    /** Mot sheet chi tiet: tham chieu ma cha qua cot parentField (loai tra cuu parentRef). */
    public record Detail(String sheetName, SpecImporter importer, String parentRef) {
    }

    /** Dong chi tiet da kiem tra; pseudo: id tam (am) -> ma cha, dung de doi sang id that sau khi ghi cha. */
    private record Tagged(int sheet, Object item, Map<Long, String> pseudo) {
    }

    private final SpecImporter head;
    private final String headSheet;
    private final String headCodeKey;
    private final List<Detail> details;

    public CompositeImporter(SpecImporter head, String headSheet, String headCodeKey, List<Detail> details) {
        this.head = head;
        this.headSheet = headSheet;
        this.headCodeKey = headCodeKey;
        this.details = details;
    }

    @Override public String key() { return head.key(); }
    @Override public String label() { return head.label(); }
    @Override public int order() { return head.order(); }

    @Override
    public String description() {
        StringBuilder sb = new StringBuilder(head.description());
        sb.append(" Tệp có ").append(1 + details.size()).append(" sheet: \"").append(headSheet).append('"');
        for (Detail d : details) sb.append(", \"").append(d.sheetName()).append('"');
        sb.append(".");
        return sb.toString();
    }

    @Override public List<Column> columns() { return head.columns(); }

    @Override
    public List<SheetDef> sheets() {
        List<SheetDef> out = new ArrayList<>();
        out.add(new SheetDef(headSheet, head.columns()));
        for (Detail d : details) out.add(new SheetDef(d.sheetName(), d.importer().columns()));
        return out;
    }

    @Override
    public Prepared prepare(List<ImportRow> rows) {
        return prepareSheets(List.of(rows));
    }

    @Override
    public Prepared prepareSheets(List<List<ImportRow>> data) {
        List<RowError> errors = new ArrayList<>();
        List<Object> items = new ArrayList<>();

        List<ImportRow> headRows = data.get(0);
        Prepared hp = head.prepare(headRows);
        addErrors(errors, headSheet, hp.errors());
        for (Object o : hp.items()) items.add(new Tagged(0, o, null));

        // Ma khai o sheet dau -> id tam am, de sheet chi tiet tham chieu duoc truoc khi ghi
        Map<Long, String> pseudo = new HashMap<>();
        Map<String, Long> pseudoByCode = new HashMap<>();
        long next = -1;
        for (ImportRow r : headRows) {
            String code = r.get(headCodeKey);
            if (code.isEmpty()) continue;
            String up = code.trim().toUpperCase(Locale.ROOT);
            if (pseudoByCode.containsKey(up)) continue;
            pseudoByCode.put(up, next);
            pseudo.put(next, up);
            next--;
        }

        for (int i = 0; i < details.size(); i++) {
            Detail d = details.get(i);
            List<ImportRow> rows = i + 1 < data.size() ? data.get(i + 1) : List.of();
            if (rows.isEmpty()) continue;
            Prepared dp = d.importer().prepare(rows, Map.of(d.parentRef(), pseudoByCode));
            addErrors(errors, d.sheetName(), dp.errors());
            for (Object o : dp.items()) items.add(new Tagged(i + 1, o, pseudo));
        }
        return new Prepared(items, errors);
    }

    private static void addErrors(List<RowError> into, String sheet, List<RowError> from) {
        for (RowError e : from) into.add(new RowError(e.row(), sheet + " › " + e.column(), e.message()));
    }

    @Override
    public void persist(List<Object> items) {
        List<Object> headItems = new ArrayList<>();
        for (Object o : items) {
            Tagged t = (Tagged) o;
            if (t.sheet() == 0) headItems.add(t.item());
        }
        head.persist(headItems);
        for (int i = 0; i < details.size(); i++) {
            Detail d = details.get(i);
            Map<String, Long> real = null;
            List<Object> batch = new ArrayList<>();
            for (Object o : items) {
                Tagged t = (Tagged) o;
                if (t.sheet() != i + 1) continue;
                Object[] a = (Object[]) t.item();
                if (a[0] instanceof Long id && id < 0) {
                    if (real == null) real = d.importer().lookupsMap(d.parentRef());
                    a[0] = real.get(t.pseudo().get(id));
                }
                batch.add(a);
            }
            d.importer().persist(batch);
        }
    }

    @Override
    public List<RefRow> references() {
        List<RefRow> out = new ArrayList<>(head.references());
        for (Detail d : details) out.addAll(d.importer().references());
        return out;
    }
}
