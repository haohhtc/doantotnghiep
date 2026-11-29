-- V63: User tu 1 Chi nhanh duy nhat (cot branch_id) sang NHIEU Chi nhanh (bang user_branch) - 1
-- nguoi quyen cao (vd Quan ly vung) co the duoc gan quan ly 2-3 chi nhanh cung luc, khong chi 1.
-- ADMIN van xem/chon duoc het moi Chi nhanh nhu truoc (khong doi, xu ly rieng o Frontend/Backend
-- - khong lien quan bang nay); nguoi khong phai ADMIN chi xem/chon duoc trong dung tap da gan o day.

CREATE TABLE user_branch (
    user_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    PRIMARY KEY (user_id, branch_id),
    FOREIGN KEY (user_id) REFERENCES user(id),
    FOREIGN KEY (branch_id) REFERENCES branch(id)
);

INSERT INTO user_branch (user_id, branch_id)
SELECT id, branch_id FROM user WHERE branch_id IS NOT NULL;

ALTER TABLE user DROP FOREIGN KEY user_ibfk_4;
ALTER TABLE user DROP COLUMN branch_id;
