ALTER TABLE delivery_order
    ADD COLUMN source_stock_issued BOOLEAN NOT NULL DEFAULT FALSE;
