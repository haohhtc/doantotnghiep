package com.erpqlkho.backend.mdmimport;

import java.util.List;

/** Mot nhom du lieu nen co the nhap tu Excel. Moi nhom la mot Spring bean. */
public interface MdmImporter {

    /** Dung trong duong dan API: suppliers, products, customers. */
    String key();

    String label();

    String description();

    /** Thu tu nen nhap (nhom phu thuoc phai nhap sau nhom ma no tham chieu). */
    int order();

    List<Column> columns();

    /** Cac sheet cua tep. Mac dinh mot sheet "Du lieu"; nhom co chi tiet (vd nhom hang + san pham) co nhieu sheet. */
    default List<SheetDef> sheets() {
        return List.of(new SheetDef("Dữ liệu", columns()));
    }

    /** Kiem tra du lieu cua tat ca sheet (theo thu tu sheets()). */
    default Prepared prepareSheets(List<List<ImportRow>> data) {
        return prepare(data.get(0));
    }

    /** Kiem tra toan bo cac dong, KHONG ghi gi vao co so du lieu. */
    Prepared prepare(List<ImportRow> rows);

    /** Ghi cac doi tuong da kiem tra. Goi trong mot giao dich, loi thi hoan tac ca lo. */
    void persist(List<Object> items);

    /** Danh sach ma hop le de nguoi dung tra cuu trong tep mau. */
    List<RefRow> references();
}
