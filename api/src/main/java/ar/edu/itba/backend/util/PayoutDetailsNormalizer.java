package ar.edu.itba.backend.util;

import ar.edu.itba.backend.dto.PayoutDetailsPatchDTO;

import java.util.function.Consumer;

public final class PayoutDetailsNormalizer {

    private PayoutDetailsNormalizer() {
    }

    public static String requirePayoutCbu(String raw) {
        String normalized = PayoutCbuValidator.normalizeCbu(raw);
        if (normalized == null) {
            throw new IllegalArgumentException("El CBU es obligatorio");
        }
        return normalized;
    }

    public static void applyPatch(
        PayoutDetailsPatchDTO dto,
        Consumer<String> setCbu,
        Consumer<String> setAlias
    ) {
        setCbu.accept(requirePayoutCbu(dto.payoutCbu()));
        if (dto.payoutAlias() != null) {
            setAlias.accept(PayoutCbuValidator.normalizeAlias(dto.payoutAlias()));
        }
    }
}
