ALTER TABLE goods_issue_item
    ADD COLUMN uom_id BIGINT NULL,
    ADD COLUMN base_quantity DECIMAL(18,3) NULL,
    ADD CONSTRAINT fk_goods_issue_item_uom FOREIGN KEY (uom_id) REFERENCES uom(id);

UPDATE goods_issue_item SET base_quantity = quantity;

ALTER TABLE goods_receipt_detail
    MODIFY COLUMN unit_price DECIMAL(18,2) NULL,
    MODIFY COLUMN amount DECIMAL(18,2) NULL;
