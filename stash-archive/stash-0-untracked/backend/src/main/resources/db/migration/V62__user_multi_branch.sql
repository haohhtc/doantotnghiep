-- Chuyen user.branch_id (1 chi nhanh) sang bang trung gian user_branch (nhieu chi nhanh).
-- Hibernate validate mode bo qua cot branch_id con lai tren fresh install (khong loi).

CREATE TABLE IF NOT EXISTS user_branch (
    user_id  BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    PRIMARY KEY (user_id, branch_id),
    CONSTRAINT fk_ub_user   FOREIGN KEY (user_id)   REFERENCES `user`(id)   ON DELETE CASCADE,
    CONSTRAINT fk_ub_branch FOREIGN KEY (branch_id) REFERENCES branch(id)   ON DELETE CASCADE
);
