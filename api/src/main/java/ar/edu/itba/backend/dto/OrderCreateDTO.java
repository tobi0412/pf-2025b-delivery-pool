package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public record OrderCreateDTO(
    @JsonProperty("description")
    @NotBlank(message = "La descripción es requerida")
    String description,
    
    @JsonProperty("destinationAddress")
    @NotBlank(message = "La dirección de destino es requerida")
    String destinationAddress,

    @JsonProperty("destinationLatitude")
    Double destinationLatitude,

    @JsonProperty("destinationLongitude")
    Double destinationLongitude,
    
    @JsonProperty("businessId")
    @NotNull(message = "El ID del negocio es requerido")
    Long businessId,
    
    @JsonProperty("amount")
    @NotNull(message = "El monto es requerido")
    BigDecimal amount,
    
    @JsonProperty("notes")
    String notes,
    
    @JsonProperty("clientPhone")
    @NotBlank(message = "El teléfono del cliente es requerido")
    String clientPhone,
    
    @JsonProperty("estimatedReadyTime")
    LocalDateTime estimatedReadyTime,
    
    @JsonProperty("paymentMethod")
    @NotBlank(message = "El método de pago es requerido")
    String paymentMethod
) {
}
