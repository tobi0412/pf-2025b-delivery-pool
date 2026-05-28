# syntax=docker/dockerfile:1.7
FROM maven:3.9.6-eclipse-temurin-21 AS build
WORKDIR /app

# 1) Cachear dependencias de Maven (se invalida solo si cambia pom.xml)
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -ntp -DskipTests -Dmaven.wagon.http.retryHandler.count=5 dependency:go-offline

# 2) Compilar con el mismo cache de ~/.m2
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -ntp -DskipTests -Dmaven.wagon.http.retryHandler.count=5 clean package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
