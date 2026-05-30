package ar.edu.itba.backend.service;

import ar.edu.itba.backend.config.CashCompensationProperties;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PaymentProofSupportTest {

    @Test
    void validateMime_acceptsJpgAlias() {
        assertDoesNotThrow(() -> PaymentProofSupport.validateMime("image/jpg"));
    }

    @Test
    void validateMime_rejectsUnknown() {
        assertThrows(IllegalArgumentException.class, () -> PaymentProofSupport.validateMime("text/plain"));
    }

    @Test
    void readFile_rejectsEmpty() {
        var props = new CashCompensationProperties();
        props.setProofMaxBytes(1_000_000);
        assertThrows(
            IllegalArgumentException.class,
            () -> PaymentProofSupport.readFile(new MockMultipartFile("f", new byte[0]), props)
        );
    }
}
