package com.erpqlkho.gateway;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

// Circuit breaker (Resilience4j) chuyen ve day khi AI service bi tat / loi lien tuc / qua thoi gian
// cho: tra 503 kem thong bao ro rang ngay lap tuc, thay vi de trinh duyet treo cho het timeout.
// Nghiep vu ban hang/kho (Backend) KHONG bi anh huong khi 1 AI service gap su co - dung tinh than
// "co lap loi" cua microservice.
@RestController
public class FallbackController {

    private static final Map<String, String> NAMES = Map.of(
            "forecasting", "Dự báo nhu cầu (AI-01)",
            "stock-risk", "Cảnh báo tồn kho (AI-02)",
            "anomaly", "Phát hiện bất thường (AI-03)",
            "chatbot", "Chatbot (AI-04)",
            "reports", "Báo cáo");

    @RequestMapping("/fallback/{service}")
    public ResponseEntity<Map<String, Object>> fallback(@PathVariable String service) {
        String name = NAMES.getOrDefault(service, service);
        String message = "Dịch vụ " + name + " tạm thời không phản hồi, vui lòng thử lại sau.";
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                "success", false,
                "message", message,
                "detail", message,
                "service", service,
                "source", "api-gateway"));
    }
}
