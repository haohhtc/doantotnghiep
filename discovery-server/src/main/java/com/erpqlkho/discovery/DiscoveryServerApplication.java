package com.erpqlkho.discovery;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.netflix.eureka.server.EnableEurekaServer;

// Service Registry cua he thong. Dashboard: http://localhost:8761 - liet ke moi service dang chay
// (ERP-BACKEND, API-GATEWAY, AI-FORECASTING, AI-STOCK-RISK, AI-ANOMALY, AI-CHATBOT, AI-REPORTS)
// kem so instance va trang thai UP/DOWN.
@SpringBootApplication
@EnableEurekaServer
public class DiscoveryServerApplication {

    public static void main(String[] args) {
        SpringApplication.run(DiscoveryServerApplication.class, args);
    }
}
