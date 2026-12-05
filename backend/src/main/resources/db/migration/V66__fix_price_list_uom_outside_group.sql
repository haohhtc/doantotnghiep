-- V66: Sua dong Bang gia khai theo DVT KHONG con thuoc nhom quy doi cua san pham.
-- Nguyen nhan: V(10/2026) chuyen Chocopie/Custas sang nhom quy doi moi (Goi/Hop/Thung, khong co
-- "Cai") nhung Bang gia van giu gia theo "Cai" (nhom cu: hop 12 cai = nhom moi: hop 12 goi, tuc
-- 1 Cai = 1 Goi) -> tra gia (/api/price-lists/lookup) bao loi "Don vi tinh Cai khong thuoc nhom quy
-- doi cua san pham ..." va KHONG dat duoc don cho cac san pham nay tren Web.
-- Cach sua: doi DVT dong gia do sang DVT CO SO cua nhom quy doi hien tai (giu nguyen don gia, vi
-- don vi co so cu va moi tuong duong 1:1), chi khi chua co san dong gia DVT co so cung bang gia.

UPDATE price_list_item pli
    JOIN product p ON p.id = pli.product_id
    JOIN uom_group g ON g.id = p.uom_group_id
SET pli.uom_id = g.base_uom_id
WHERE pli.uom_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM uom_conversion c WHERE c.uom_group_id = p.uom_group_id AND c.uom_id = pli.uom_id)
  AND NOT EXISTS (SELECT 1 FROM (SELECT price_list_id, product_id, uom_id FROM price_list_item) x
                  WHERE x.price_list_id = pli.price_list_id AND x.product_id = pli.product_id AND x.uom_id = g.base_uom_id);
