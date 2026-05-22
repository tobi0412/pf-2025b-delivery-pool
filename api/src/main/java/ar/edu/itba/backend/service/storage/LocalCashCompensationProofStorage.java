package ar.edu.itba.backend.service.storage;

import ar.edu.itba.backend.config.CashCompensationProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

@Service
@ConditionalOnProperty(name = "app.cash-compensation.storage", havingValue = "local", matchIfMissing = true)
public class LocalCashCompensationProofStorage implements CashCompensationProofStorage {

    private final Path baseDir;

    public LocalCashCompensationProofStorage(CashCompensationProperties properties) throws IOException {
        String configured = properties.getLocalStoragePath();
        if (configured != null && !configured.isBlank()) {
            baseDir = Path.of(configured);
        } else {
            baseDir = Path.of(System.getProperty("java.io.tmpdir"), "cash-compensation-proofs");
        }
        Files.createDirectories(baseDir);
    }

    @Override
    public StoredProof store(
        long poolId,
        long cycleId,
        long transferId,
        String originalFilename,
        String contentType,
        byte[] content
    ) {
        String key = ProofStorageSupport.objectKey(poolId, cycleId, transferId, originalFilename, contentType);
        Path target = baseDir.resolve(key);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, content);
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo guardar el comprobante", e);
        }
        return new StoredProof(key, contentType, content);
    }

    @Override
    public Optional<StoredProof> read(String storageKey) {
        Path path = baseDir.resolve(storageKey);
        if (!Files.isRegularFile(path)) {
            return Optional.empty();
        }
        try {
            byte[] bytes = Files.readAllBytes(path);
            String contentType = Files.probeContentType(path);
            return Optional.of(new StoredProof(storageKey, contentType != null ? contentType : "application/octet-stream", bytes));
        } catch (IOException e) {
            return Optional.empty();
        }
    }
}
