package com.erpqlkho.gateway;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

// Cong vao duy nhat (port 8000) cho Web/App. Bang dinh tuyen: application.yml (spring.cloud.gateway.routes).
// Xem danh sach route dang chay: GET http://localhost:8000/actuator/gateway/routes
@SpringBootApplication
public class ApiGatewayApplication {

    public static void main(String[] args) {
        SpringApplication.run(ApiGatewayApplication.class, args);
    }
}
