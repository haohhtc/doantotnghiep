-- Nhat ky dang nhap TAP TRUNG (moi cong ty) de nha cung cap theo doi/phat hien do mat khau, va co so khoa tai khoan.
-- (Moi cong ty van co nhat ky dang nhap rieng trong database cua minh - day la ban tong hop cho nha cung cap.)

CREATE TABLE login_audit (
    id           BIGINT       NOT NULL AUTO_INCREMENT,
    tenant_code  VARCHAR(10)  NOT NULL,
    username     VARCHAR(100) NOT NULL,
    success      TINYINT(1)   NOT NULL,
    reason       VARCHAR(30)  NULL COMMENT 'BAD_CREDENTIALS | LOCKED (null neu thanh cong)',
    ip_address   VARCHAR(64)  NULL,
    user_agent   VARCHAR(255) NULL,
    created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_login_lookup (tenant_code, username, created_at),
    KEY idx_login_time (created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Chinh sach khoa tai khoan CHO TUNG cong ty: sai qua N lan lien tiep -> khoa tam M phut.
ALTER TABLE tenant
    ADD COLUMN max_failed_logins INT NOT NULL DEFAULT 5  COMMENT 'Sai mat khau lien tiep toi da truoc khi khoa',
    ADD COLUMN lockout_minutes   INT NOT NULL DEFAULT 15 COMMENT 'Thoi gian khoa tam (phut)';
