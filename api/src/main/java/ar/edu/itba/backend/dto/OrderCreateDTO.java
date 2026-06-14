package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;

public record OrderCreateDTO(
    @JsonProperty("description")
    @NotBlank(message = "La descripción es requerida")
    String description,

    @JsonProperty("destination_address")
    @JsonAlias("destinationAddress")
    @NotBlank(message = "La dirección de destino es requerida")
    String destinationAddress,

    @JsonProperty("destination_latitude")
    @JsonAlias("destinationLatitude")
    Double destinationLatitude,

    @JsonProperty("destination_longitude")
    @JsonAlias("destinationLongitude")
    Double destinationLongitude,

    @JsonProperty("business_id")
    @JsonAlias("businessId")
    @NotNull(message = "El ID del negocio es requerido")
    Long businessId,

    @JsonProperty("amount")
    @NotNull(message = "El monto es requerido")
    BigDecimal amount,

    @JsonProperty("notes")
    String notes,

    @JsonProperty("client_phone")
    @JsonAlias("clientPhone")
    @NotBlank(message = "El teléfono del cliente es requerido")
    String clientPhone,

    @JsonProperty("estimated_ready_time")
    @JsonAlias("estimatedReadyTime")
    Instant estimatedReadyTime,

    @JsonProperty("payment_method")
    @JsonAlias("paymentMethod")
    @NotBlank(message = "El método de pago es requerido")
    String paymentMethod
) {
}
