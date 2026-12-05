# Backend Spring Boot - build bang Maven roi chay bang JRE gon (multi-stage).
# Build ngay tren server (Oracle ARM64) - image maven/temurin deu co ban arm64.
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
# Tai truoc dependency thanh 1 layer rieng - doi code khong phai tai lai.
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B package -DskipTests

FROM eclipse-temurin:17-jre
WORKDIR /app
ENV TZ=Asia/Ho_Chi_Minh
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
