package ar.edu.itba.backend.util;

public final class PayoutCbuValidator {

    private PayoutCbuValidator() {
    }

    public static String normalizeCbu(String raw) {
        if (raw == null) {
            return null;
        }
        String digits = raw.replaceAll("\\s+", "");
        if (digits.isEmpty()) {
            return null;
        }
        if (!digits.matches("\\d{22}")) {
            throw new IllegalArgumentException("El CBU debe tener 22 dígitos");
        }
        return digits;
    }

    public static String normalizeAlias(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
