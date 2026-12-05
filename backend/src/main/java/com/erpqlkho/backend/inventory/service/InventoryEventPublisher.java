package com.erpqlkho.backend.inventory.service;

import com.erpqlkho.backend.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

// Phat tin hieu realtime cho CA Web ERP (qua /ws, SockJS) LAN App Van-Sale (qua /ws-native, native
// WebSocket - xem config/WebSocketConfig.java), CUNG 1 broker "/topic/inventory" - CHI phat loai su
// kien + ten/id NVBH + chi nhanh + so phieu, KHONG phat so lieu ton kho that (ben nhan tu goi lai
// REST API co JWT de lay so that). branchId de Web loc theo Chi nhanh dang chon o Header; employeeId
// de App loc "co phai chuyen cua minh khong" (vd ADVANCE_CONFIRMED - bao rieng dung NVBH co phieu
// vua duoc duyet, khong lam phien NVBH khac).
//
// Gui SAU KHI COMMIT: ben nhan tai lai ngay khi nhan tin - gui truoc commit thi co the doc lai DB
// van chua thay du lieu moi (hoac giao dich bi rollback ma tin van da di).
@Service
@RequiredArgsConstructor
public class InventoryEventPublisher {

    public static final String STOCK_CHANGED = "STOCK_CHANGED";
    private static final Object STOCK_BRANCHES_KEY = new Object();

    private final SimpMessagingTemplate messagingTemplate;

    public void publish(String eventType, String employeeName, Long branchId, Long employeeId, String docNumber) {
        Map<String, Object> payload = payload(eventType, employeeName, branchId, employeeId, docNumber);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send(payload);
                }
            });
        } else {
            send(payload);
        }
    }

    // Ton kho vua doi o chi nhanh nay (StockService goi o MOI lan cong/tru/kiem ke). 1 phieu nhieu
    // dong hang chi bao 1 lan cho moi chi nhanh trong cung giao dich, tranh ban hang chuc tin.
    @SuppressWarnings("unchecked")
    public void stockChanged(Long branchId) {
        if (branchId == null) return;
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            send(payload(STOCK_CHANGED, "", branchId, null, null));
            return;
        }
        Set<Long> pending = (Set<Long>) TransactionSynchronizationManager.getResource(STOCK_BRANCHES_KEY);
        if (pending == null) {
            Set<Long> branches = new LinkedHashSet<>();
            String tenant = TenantContext.getTenant();
            TransactionSynchronizationManager.bindResource(STOCK_BRANCHES_KEY, branches);
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    for (Long b : branches) {
                        Map<String, Object> p = payload(STOCK_CHANGED, "", b, null, null);
                        p.put("tenant", tenant);
                        send(p);
                    }
                }

                @Override
                public void afterCompletion(int status) {
                    TransactionSynchronizationManager.unbindResourceIfPossible(STOCK_BRANCHES_KEY);
                }
            });
            pending = branches;
        }
        pending.add(branchId);
    }

    private Map<String, Object> payload(String eventType, String employeeName, Long branchId, Long employeeId, String docNumber) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("eventType", eventType);
        payload.put("employeeName", employeeName == null ? "" : employeeName);
        payload.put("branchId", branchId);
        payload.put("employeeId", employeeId);
        payload.put("docNumber", docNumber);
        // Moi Cong ty 1 database rieng nen branchId/employeeId TRUNG NHAU giua cac Cong ty (cung
        // bat dau tu 1) - kem ma tenant de ben nhan bo qua tin hieu cua Cong ty khac.
        payload.put("tenant", TenantContext.getTenant());
        return payload;
    }

    private void send(Map<String, Object> payload) {
        messagingTemplate.convertAndSend("/topic/inventory", payload);
    }
}
