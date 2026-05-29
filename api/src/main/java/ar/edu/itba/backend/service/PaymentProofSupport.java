package ar.edu.itba.backend.service;

import ar.edu.itba.backend.config.CashCompensationProperties;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Set;

final class PaymentProofSupport {

    private static final Set<String> ALLOWED_MIME = Set.of(
        "application/pdf",
        "image/jpeg",
        "image/jpg",
        "image/png"
    );

    private PaymentProofSupport() {
    }

    static byte[] readFile(MultipartFile file, CashCompensationProperties properties) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Archivo vacío");
        }
        if (file.getSize() > properties.getProofMaxBytes()) {
            throw new IllegalArgumentException("El archivo supera el tamaño máximo permitido");
        }
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new IllegalArgumentException("No se pudo leer el archivo");
        }
    }

    static void validateMime(String contentType) {
        if (contentType == null || !ALLOWED_MIME.contains(contentType.toLowerCase())) {
            throw new IllegalArgumentException("Tipo de archivo no permitido (PDF, JPG o PNG)");
        }
    }
}
