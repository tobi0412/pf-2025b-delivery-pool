package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertFalse;

class OrderValidationIntegrationTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    void orderCreate_blankDestinationAddress_failsValidation() {
        OrderCreateDTO dto = new OrderCreateDTO(
            "Pedido",
            "   ",
            null,
            null,
            1L,
            new BigDecimal("100"),
            null,
            "111",
            null,
            "CASH"
        );
        Set<ConstraintViolation<OrderCreateDTO>> violations = validator.validate(dto);
        assertFalse(violations.isEmpty());
    }
}
