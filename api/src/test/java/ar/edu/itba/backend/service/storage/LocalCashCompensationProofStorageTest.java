package ar.edu.itba.backend.service.storage;

import ar.edu.itba.backend.config.CashCompensationProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LocalCashCompensationProofStorageTest {

    @TempDir
    Path tempDir;

    private LocalCashCompensationProofStorage storage;

    @BeforeEach
    void setUp() throws Exception {
        CashCompensationProperties properties = new CashCompensationProperties();
        properties.setLocalStoragePath(tempDir.toString());
        storage = new LocalCashCompensationProofStorage(properties);
    }

    @Test
    void storeAndRead_roundTrip() {
        byte[] content = "%PDF-1.4 test".getBytes();
        CashCompensationProofStorage.StoredProof stored = storage.store(
            10L,
            20L,
            30L,
            "proof.pdf",
            "application/pdf",
            content
        );

        assertEquals("application/pdf", stored.contentType());
        assertArrayEquals(content, stored.content());

        CashCompensationProofStorage.StoredProof read = storage.read(stored.storageKey()).orElseThrow();
        assertArrayEquals(content, read.content());
        assertTrue(read.contentType() != null && !read.contentType().isBlank());
    }

    @Test
    void read_returnsEmptyForMissingKey() {
        assertTrue(storage.read("missing/key.pdf").isEmpty());
    }

    @Test
    void store_usesPdfExtensionWhenFilenameMissing() {
        byte[] content = new byte[] { 1, 2, 3 };
        var stored = storage.store(1L, 2L, 3L, null, "application/pdf", content);
        assertTrue(stored.storageKey().endsWith(".pdf"));
    }
}
