package ar.edu.itba.backend.service;

import ar.edu.itba.backend.service.storage.CashCompensationProofStorage;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

public final class LiquidationProofResponseHelper {

    private LiquidationProofResponseHelper() {
    }

    public static ResponseEntity<byte[]> inlineProof(CashCompensationProofStorage.StoredProof proof) {
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"comprobante\"")
            .contentType(PaymentProofSupport.responseMediaType(proof.contentType()))
            .body(proof.content());
    }
}
