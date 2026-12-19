ALTER TABLE goods_receipt_detail
    ADD COLUMN uom_id BIGINT NULL,
    ADD COLUMN base_quantity DECIMAL(18,3) NULL,
    ADD CONSTRAINT fk_grd_uom FOREIGN KEY (uom_id) REFERENCES uom(id);

UPDATE goods_receipt_detail SET base_quantity = quantity;
