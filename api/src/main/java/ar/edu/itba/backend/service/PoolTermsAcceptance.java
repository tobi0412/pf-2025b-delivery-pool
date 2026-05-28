package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;

import java.time.LocalDateTime;

final class PoolTermsAcceptance {

    private PoolTermsAcceptance() {
    }

    static void requireAndRecordBusiness(Pool pool, Business business, String termsVersion, Boolean termsAccepted) {
        if (!requiresTerms(pool)) {
            return;
        }
        validateSubmission(pool, termsVersion, termsAccepted);
        business.setTermsAcceptedAt(LocalDateTime.now());
        business.setTermsVersionAccepted(pool.getTermsVersion());
    }

    static void requireAndRecordRider(Pool pool, Rider rider, String termsVersion, Boolean termsAccepted) {
        if (!requiresTerms(pool)) {
            return;
        }
        validateSubmission(pool, termsVersion, termsAccepted);
        rider.setTermsAcceptedAt(LocalDateTime.now());
        rider.setTermsVersionAccepted(pool.getTermsVersion());
    }

    private static boolean requiresTerms(Pool pool) {
        return pool.getTermsVersion() != null && !pool.getTermsVersion().isBlank();
    }

    private static void validateSubmission(Pool pool, String termsVersion, Boolean termsAccepted) {
        if (!Boolean.TRUE.equals(termsAccepted)) {
            throw new IllegalArgumentException("Debés aceptar los términos del pool.");
        }
        if (termsVersion == null || !pool.getTermsVersion().equals(termsVersion.trim())) {
            throw new IllegalArgumentException("terms_version no coincide con la versión actual del pool.");
        }
    }
}
