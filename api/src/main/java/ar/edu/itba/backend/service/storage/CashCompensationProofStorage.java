package ar.edu.itba.backend.service.storage;

import java.util.Optional;

public interface CashCompensationProofStorage {

    StoredProof store(long poolId, long cycleId, long transferId, String originalFilename, String contentType, byte[] content);

    Optional<StoredProof> read(String storageKey);

    record StoredProof(String storageKey, String contentType, byte[] content) {
    }
}
