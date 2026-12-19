ALTER TABLE purchase_request_item
    ADD COLUMN uom_id BIGINT NULL,
    ADD COLUMN base_quantity DECIMAL(18,3) NULL,
    ADD CONSTRAINT fk_purchase_request_item_uom FOREIGN KEY (uom_id) REFERENCES uom(id);
