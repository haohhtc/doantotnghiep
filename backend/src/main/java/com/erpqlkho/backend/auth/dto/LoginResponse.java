package com.erpqlkho.backend.auth.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;

import java.util.List;

@Getter
@AllArgsConstructor
public class LoginResponse {

    private String token;
    private String username;
    private String fullName;
    private String role;
    // Chi nhanh CHINH (dau tien trong branches) - null neu ADMIN hoac tai khoan chua duoc gan chi
    // nhanh nao. Frontend dung de gui kem len AI Chatbot, chan khong cho hoi du lieu cua chi
    // nhanh/NPP khac - xem ai-services/chatbot/main.py. Giu lai de tuong thich nguoc (AI Chatbot
    // chi ho tro loc theo 1 chi nhanh).
    private String branchCode;
    private String branchName;
    // TOAN BO chi nhanh tai khoan nay duoc gan quan ly (User.branches, xem V63__user_multi_branch.sql)
    // - rong neu ADMIN (khong gioi han) hoac chua gan. Frontend dung de gioi han dropdown "Chi
    // nhanh" o Header: ADMIN luon thay het, nguoi khac CHI duoc xem/chuyen trong dung danh sach nay.
    private List<BranchSummary> branches;

    public record BranchSummary(Long id, String code, String name) {
    }
    // Danh sach ma quyen chi tiet DA DUOC GIAI QUYET (ADMIN = toan bo catalog, nguoi khac = dung
    // cot user.permissions) - Frontend luu vao localStorage, dung qua hasPermission() de an/hien
    // nut Them/Sua/Xac nhan/Huy... o 7 nhom uu tien (xem utils/auth.js, PermissionCatalog.java).
    private List<String> permissions;
    // Cap HO (ADMIN hoac duoc gan chi nhanh HO - xem BranchAccess): xem moi chi nhanh + AI/Bao cao
    // toan Cong ty. false = chi du lieu cac chi nhanh trong "branches" (vd adminNPP_xx).
    private boolean headOffice;
}
