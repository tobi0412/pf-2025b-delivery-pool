package ar.edu.itba.backend.service.storage;

import java.util.Locale;

final class ProofStorageSupport {

    private ProofStorageSupport() {
    }

    static String objectKey(long poolId, long cycleId, long transferId, String originalFilename, String contentType) {
        return poolId + "/" + cycleId + "/" + transferId + extension(originalFilename, contentType);
    }

    static String extension(String originalFilename, String contentType) {
        if (originalFilename != null && originalFilename.contains(".")) {
            return originalFilename.substring(originalFilename.lastIndexOf('.')).toLowerCase(Locale.ROOT);
        }
        if ("image/png".equals(contentType)) {
            return ".png";
        }
        if ("image/jpeg".equals(contentType) || "image/jpg".equals(contentType)) {
            return ".jpg";
        }
        if ("application/pdf".equals(contentType)) {
            return ".pdf";
        }
        return ".bin";
    }
}
