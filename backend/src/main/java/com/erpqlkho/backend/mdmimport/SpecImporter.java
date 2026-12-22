package com.erpqlkho.backend.mdmimport;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.BiFunction;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Predicate;

/**
 * Importer khai bao bang danh sach cot: moi cot co kieu (chu, email, co/khong, ngay, so, tham chieu ma...)
 * nen viec kiem tra, doc gia tri va tra cuu ma dung chung, moi danh muc chi can mo ta cot va cach ghi.
 */
public class SpecImporter extends AbstractImporter {

    public enum Kind { TEXT, EMAIL, BOOL, DATE, DEC, INT, REF, REFS, ENUM }

    public record F(String key, String label, boolean required, String hint, String example,
                    Kind kind, int max, String ref, List<String> enums) {
        public Column column() {
            return new Column(key, label, required, hint, example);
        }
    }

    // ---- khai bao cot ----
    public static F text(String key, String label, boolean req, int max, String example) {
        return new F(key, label, req, "Tối đa " + max + " ký tự" + (req ? "" : ", không bắt buộc"), example, Kind.TEXT, max, null, null);
    }
    public static F email(String key, String label, boolean req, String example) {
        return new F(key, label, req, "Đúng định dạng email", example, Kind.EMAIL, 255, null, null);
    }
    public static F bool(String key, String label, String example) {
        return new F(key, label, false, "Có / Không (để trống = Có)", example, Kind.BOOL, 0, null, null);
    }
    public static F boolDef(String key, String label, String hint, String example) {
        return new F(key, label, false, hint, example, Kind.BOOL, 0, null, null);
    }
    public static F date(String key, String label, boolean req, String example) {
        return new F(key, label, req, "Ngày dạng dd/MM/yyyy hoặc yyyy-MM-dd", example, Kind.DATE, 0, null, null);
    }
    public static F dec(String key, String label, boolean req, String hint, String example) {
        return new F(key, label, req, hint, example, Kind.DEC, 0, null, null);
    }
    public static F integer(String key, String label, boolean req, String hint, String example) {
        return new F(key, label, req, hint, example, Kind.INT, 0, null, null);
    }
    public static F ref(String key, String label, boolean req, String refName, String refLabel, String example) {
        return new F(key, label, req, "Mã trong sheet Mã tham chiếu, loại " + refLabel, example, Kind.REF, 0, refName, null);
    }
    public static F refs(String key, String label, String refName, String refLabel, String example) {
        return new F(key, label, false, "Mã " + refLabel + ", nhiều mã cách nhau dấu chấm phẩy (;)", example, Kind.REFS, 0, refName, null);
    }
    public static F enumOf(String key, String label, boolean req, String example, String... values) {
        return new F(key, label, req, "Một trong: " + String.join(", ", values), example, Kind.ENUM, 0, null, List.of(values));
    }

    /** Gia tri cac cot cua mot dong sau khi da doc va kiem tra kieu. */
    public static final class V {
        private final Map<String, Object> vals = new HashMap<>();
        public String str(String k) { return (String) vals.get(k); }
        public Long id(String k) { return (Long) vals.get(k); }
        @SuppressWarnings("unchecked")
        public List<Long> ids(String k) { Object o = vals.get(k); return o == null ? List.of() : (List<Long>) o; }
        public Boolean bool(String k) { return (Boolean) vals.get(k); }
        public LocalDate date(String k) { return (LocalDate) vals.get(k); }
        public BigDecimal dec(String k) { return (BigDecimal) vals.get(k); }
        public Integer integer(String k) { return (Integer) vals.get(k); }
    }

    /** Cho ham build bao loi them (vd kiem tra cheo dia gioi). */
    public interface Reporter {
        void error(String column, String message);
    }

    private static final List<DateTimeFormatter> DATE_FORMATS = List.of(
            DateTimeFormatter.ofPattern("d/M/uuuu"), DateTimeFormatter.ISO_LOCAL_DATE,
            DateTimeFormatter.ofPattern("d-M-uuuu"), DateTimeFormatter.ofPattern("d.M.uuuu"));
    private static final Set<String> TRUE_WORDS = Set.of("1", "true", "yes", "y", "x", "co", "có", "hoat dong", "hoạt động");
    private static final Set<String> FALSE_WORDS = Set.of("0", "false", "no", "n", "khong", "không", "ngung", "ngừng", "ngung hoat dong", "ngừng hoạt động");

    private final Lookups lookups;
    private final String key;
    private final String label;
    private final String description;
    private final int order;
    private final List<F> fields;
    private final BiFunction<V, Reporter, Object> build;
    private final Consumer<Object> persist;
    private String codeKey;
    private String codeLabel;
    private Predicate<String> codeExists;
    private Function<V, String> pairKey;
    private String pairLabel;
    private List<String> extraRefs = List.of();

    public SpecImporter(Lookups lookups, String key, String label, String description, int order, List<F> fields,
                        BiFunction<V, Reporter, Object> build, Consumer<Object> persist) {
        this.lookups = lookups;
        this.key = key;
        this.label = label;
        this.description = description;
        this.order = order;
        this.fields = fields;
        this.build = build;
        this.persist = persist;
    }

    /** Cot ma phai khong trung trong tep va chua co trong he thong. */
    public SpecImporter code(String codeKey, Predicate<String> exists) {
        this.codeKey = codeKey;
        this.codeExists = exists;
        for (F f : fields) if (f.key().equals(codeKey)) this.codeLabel = f.label();
        return this;
    }

    /** Cap khoa (vd nhom + san pham) khong duoc lap lai trong tep. */
    public SpecImporter pair(String label, Function<V, String> pairKey) {
        this.pairLabel = label;
        this.pairKey = pairKey;
        return this;
    }

    /** Them cac danh muc tra cuu hien trong sheet Ma tham chieu du khong co cot tham chieu truc tiep. */
    public SpecImporter alsoRefs(String... names) {
        this.extraRefs = List.of(names);
        return this;
    }

    /** Bang ma -> id hien tai cua mot danh muc tra cuu (doc lai tu co so du lieu). */
    Map<String, Long> lookupsMap(String refName) {
        return lookups.map(refName);
    }

    @Override public String key() { return key; }
    @Override public String label() { return label; }
    @Override public String description() { return description; }
    @Override public int order() { return order; }

    @Override
    public List<Column> columns() {
        List<Column> out = new ArrayList<>();
        for (F f : fields) out.add(f.column());
        return out;
    }

    @Override
    public Prepared prepare(List<ImportRow> rows) {
        return prepare(rows, Map.of());
    }

    /** extra: ma khai o sheet khac cua cung tep (ten danh muc -> ma viet hoa -> id tam) coi nhu hop le. */
    public Prepared prepare(List<ImportRow> rows, Map<String, Map<String, Long>> extra) {
        Ctx ctx = new Ctx();
        Map<String, Map<String, Long>> maps = new HashMap<>();
        for (F f : fields) {
            if (f.ref() != null && !maps.containsKey(f.ref())) {
                Map<String, Long> m = lookups.map(f.ref());
                if (extra.containsKey(f.ref())) m.putAll(extra.get(f.ref()));
                maps.put(f.ref(), m);
            }
        }
        Set<String> seenPairs = new LinkedHashSet<>();
        List<Object> items = new ArrayList<>();
        for (ImportRow r : rows) {
            ctx.row = r.number();
            int before = ctx.errors.size();
            V v = new V();
            for (F f : fields) parse(ctx, r, f, v, maps);
            if (codeKey != null) {
                String code = r.get(codeKey);
                checkDuplicateInFile(ctx, code, codeLabel);
                if (!code.isEmpty() && codeExists != null && codeExists.test(code)) {
                    ctx.error(codeLabel, "Mã đã tồn tại trong hệ thống: " + code);
                }
            }
            if (pairKey != null && ctx.errors.size() == before) {
                String pk = pairKey.apply(v);
                if (pk != null && !seenPairs.add(pk)) ctx.error(pairLabel, "Dòng bị lặp trong tệp");
            }
            if (ctx.errors.size() == before) {
                Object item = build.apply(v, (col, msg) -> ctx.error(col, msg));
                if (ctx.errors.size() == before && item != null) items.add(item);
            }
        }
        return new Prepared(items, ctx.errors);
    }

    private void parse(Ctx ctx, ImportRow r, F f, V v, Map<String, Map<String, Long>> maps) {
        String s = r.get(f.key());
        if (s.isEmpty()) {
            if (f.required()) ctx.error(f.label(), "Không được để trống");
            return;
        }
        switch (f.kind()) {
            case TEXT -> {
                if (checkLen(ctx, s, f.label(), f.max())) v.vals.put(f.key(), s);
            }
            case EMAIL -> {
                int e = ctx.errors.size();
                checkLen(ctx, s, f.label(), f.max());
                checkEmail(ctx, s, f.label());
                if (ctx.errors.size() == e) v.vals.put(f.key(), s);
            }
            case BOOL -> {
                String n = s.trim().toLowerCase(Locale.ROOT);
                if (TRUE_WORDS.contains(n)) v.vals.put(f.key(), Boolean.TRUE);
                else if (FALSE_WORDS.contains(n)) v.vals.put(f.key(), Boolean.FALSE);
                else ctx.error(f.label(), "Chỉ nhận Có hoặc Không: " + s);
            }
            case DATE -> {
                LocalDate d = parseDate(s);
                if (d == null) ctx.error(f.label(), "Ngày không hợp lệ (dd/MM/yyyy hoặc yyyy-MM-dd): " + s);
                else v.vals.put(f.key(), d);
            }
            case DEC -> {
                try {
                    v.vals.put(f.key(), new BigDecimal(s.replace(" ", "").replace(",", "")));
                } catch (NumberFormatException e) {
                    ctx.error(f.label(), "Không phải số: " + s);
                }
            }
            case INT -> {
                try {
                    v.vals.put(f.key(), Integer.valueOf(s.replace(" ", "").replaceAll("\\.0+$", "")));
                } catch (NumberFormatException e) {
                    ctx.error(f.label(), "Không phải số nguyên: " + s);
                }
            }
            case REF -> {
                Long id = lookup(ctx, maps.get(f.ref()), s, f.label(), f.required());
                if (id != null) v.vals.put(f.key(), id);
            }
            case REFS -> {
                List<Long> ids = new ArrayList<>();
                for (String code : s.split("[;,]")) {
                    if (code.isBlank()) continue;
                    Long id = lookup(ctx, maps.get(f.ref()), code.trim(), f.label(), false);
                    if (id != null && !ids.contains(id)) ids.add(id);
                }
                v.vals.put(f.key(), ids);
            }
            case ENUM -> {
                String up = upper(s);
                String hit = null;
                for (String e : f.enums()) if (upper(e).equals(up)) hit = e;
                if (hit == null) ctx.error(f.label(), "Giá trị không hợp lệ: " + s + " (chọn: " + String.join(", ", f.enums()) + ")");
                else v.vals.put(f.key(), hit);
            }
        }
    }

    static LocalDate parseDate(String s) {
        for (DateTimeFormatter f : DATE_FORMATS) {
            try {
                return LocalDate.parse(s.trim(), f);
            } catch (DateTimeParseException ignored) {
            }
        }
        return null;
    }

    @Override
    public void persist(List<Object> items) {
        for (Object o : items) persist.accept(o);
    }

    @Override
    public List<RefRow> references() {
        Set<String> names = new LinkedHashSet<>();
        for (F f : fields) if (f.ref() != null) names.add(f.ref());
        names.addAll(extraRefs);
        List<RefRow> out = new ArrayList<>();
        for (String n : names) out.addAll(lookups.refs(n));
        return out;
    }
}
