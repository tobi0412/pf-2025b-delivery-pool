# ========================================
# STAGE 1: Build
# ========================================
FROM gradle:8.5-jdk17 AS builder

WORKDIR /app

# Copiar archivos de configuración de Gradle primero (para mejor cacheo)
COPY gradle.properties .
COPY settings.gradle .
COPY build.gradle .

# Descargar dependencias (se cachea si no cambian los archivos de configuración)
# Usamos gradle directamente (viene en la imagen) en lugar del wrapper
RUN gradle dependencies --no-daemon || true

# Copiar código fuente
COPY src src

# Compilar la aplicación
RUN gradle bootJar --no-daemon

# ========================================
# STAGE 2: Runtime
# ========================================
FROM eclipse-temurin:17-jre-jammy

WORKDIR /app

# Crear usuario no-root para mayor seguridad
RUN groupadd -r appuser && useradd -r -g appuser appuser

# Copiar el JAR compilado desde el stage de build
COPY --from=builder /app/build/libs/*.jar app.jar

# Cambiar permisos
RUN chown -R appuser:appuser /app

# Cambiar a usuario no-root
USER appuser

# Exponer puerto
EXPOSE 8080

# Variables de entorno por defecto
ENV JAVA_OPTS="-Xmx512m -Xms256m"

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8080/actuator/health || exit 1

# Comando de inicio
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]

