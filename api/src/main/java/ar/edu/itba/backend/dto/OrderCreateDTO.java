package ar.edu.itba.backend.dto;

import java.math.BigDecimal;

public record OrderCreateDTO(
    String description,
    String destinationAddress,
    Long businessId,
    BigDecimal amount,
    String notes
) {
}
