package com.erpqlkho.backend.auth.service;

import com.erpqlkho.backend.auth.dto.LoginRequest;
import com.erpqlkho.backend.auth.dto.LoginResponse;
import com.erpqlkho.backend.auth.security.JwtUtil;
import com.erpqlkho.backend.auth.security.PermissionGrants;
import com.erpqlkho.backend.common.exception.ApiException;
import com.erpqlkho.backend.saas.LoginGuard;
import com.erpqlkho.backend.tenant.TenantContext;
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
    private final LoginGuard loginGuard;

    // @Transactional: giu Hibernate session mo trong luc method chay, vi user.getRole() la LAZY.
    // loginLogService/activeSessionService tu chay trong transaction RIENG (REQUIRES_NEW) nen
    // khong the "nhiem doc" transaction nay du ghi log co loi hay khong - xem LoginLogService.
    @Transactional
    public LoginResponse login(LoginRequest request) {
        String tenantCode = TenantContext.getTenant();
        // Khoa tam tai khoan neu dang nhap sai lien tiep (chinh sach tung cong ty trong SAAS.tenant).
        loginGuard.assertNotLocked(tenantCode, request.getUsername(), httpServletRequest);
        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.getUsername(), request.getPassword()));
        } catch (BadCredentialsException e) {
            loginGuard.record(tenantCode, request.getUsername(), false, "BAD_CREDENTIALS", httpServletRequest);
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
        loginGuard.record(tenantCode, request.getUsername(), true, null, httpServletRequest);
        loginLogService.record(request.getUsername(), true, httpServletRequest);
        activeSessionService.recordSession(user, token, httpServletRequest);

        String branchCode = !headOffice && user.getBranch() != null ? user.getBranch().getCode() : null;
        String branchName = !headOffice && user.getBranch() != null ? user.getBranch().getName() : null;
        List<LoginResponse.BranchSummary> branches = user.getBranches().stream()
                .map(b -> new LoginResponse.BranchSummary(b.getId(), b.getCode(), b.getName()))
                .toList();
        List<String> permissions = PermissionGrants.effective(user);
        return new LoginResponse(token, user.getUsername(), user.getFullName(), user.getRole().getCode(),
                branchCode, branchName, branches, permissions, headOffice);
    }
}
