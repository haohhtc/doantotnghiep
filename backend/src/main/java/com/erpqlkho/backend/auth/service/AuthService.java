package com.erpqlkho.backend.auth.service;

import com.erpqlkho.backend.auth.dto.LoginRequest;
import com.erpqlkho.backend.auth.dto.LoginResponse;
import com.erpqlkho.backend.auth.security.JwtUtil;
import com.erpqlkho.backend.common.exception.ApiException;
import com.erpqlkho.backend.system.service.ActiveSessionService;
import com.erpqlkho.backend.system.service.LoginLogService;
import com.erpqlkho.backend.user.entity.User;
import com.erpqlkho.backend.user.repository.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final JwtUtil jwtUtil;
    private final LoginLogService loginLogService;
    private final ActiveSessionService activeSessionService;
    private final HttpServletRequest httpServletRequest;

    // @Transactional: giu Hibernate session mo trong luc method chay, vi user.getRole() la LAZY.
    // loginLogService/activeSessionService tu chay trong transaction RIENG (REQUIRES_NEW) nen
    // khong the "nhiem doc" transaction nay du ghi log co loi hay khong - xem LoginLogService.
    @Transactional
    public LoginResponse login(LoginRequest request) {
        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.getUsername(), request.getPassword()));
        } catch (BadCredentialsException e) {
            loginLogService.record(request.getUsername(), false, httpServletRequest);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Sai ten dang nhap hoac mat khau");
        }

        User user = userRepository.findByUsername(request.getUsername())
                .orElseThrow(() -> ApiException.notFound("Khong tim thay tai khoan"));

        // Cap HO (adminHO gan chi nhanh HO): branchCode = null = khong gioi han (AI Chatbot loc theo
        // branchCode - neu gui "HO" se chi hoi du lieu chi nhanh HO, von khong co kho/don nao).
        boolean headOffice = com.erpqlkho.backend.auth.security.BranchAccess.isHeadOffice(user);
        String token = jwtUtil.generateToken(user.getUsername(), user.getRole().getCode(), headOffice,
                user.getBranches().stream().map(b -> b.getCode()).toList());
        loginLogService.record(request.getUsername(), true, httpServletRequest);
        activeSessionService.recordSession(user, token, httpServletRequest);

        String branchCode = !headOffice && user.getBranch() != null ? user.getBranch().getCode() : null;
        String branchName = !headOffice && user.getBranch() != null ? user.getBranch().getName() : null;
        List<LoginResponse.BranchSummary> branches = user.getBranches().stream()
                .map(b -> new LoginResponse.BranchSummary(b.getId(), b.getCode(), b.getName()))
                .toList();
        List<String> permissions = resolvePermissions(user);
        return new LoginResponse(token, user.getUsername(), user.getFullName(), user.getRole().getCode(),
                branchCode, branchName, branches, permissions, headOffice);
    }

    // ADMIN luon duoc toan bo quyen (khong doc cot user.permissions) - khop dung cach tinh
    // GrantedAuthority o CustomUserDetailsService (PERM_ dung de Backend chan that, danh sach
    // nay chi de Frontend an/hien nut cho dung UX, khong phai lop bao ve chinh).
    private List<String> resolvePermissions(User user) {
        if ("ADMIN".equals(user.getRole().getCode())) {
            return com.erpqlkho.backend.auth.security.PermissionCatalog.allCodes();
        }
        String codes = user.getPermissions();
        if (codes == null || codes.isBlank()) return List.of();
        return java.util.Arrays.stream(codes.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }
}
