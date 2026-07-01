package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import ar.edu.itba.backend.model.OrderStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;

public record OrderDTO(
    @JsonProperty("id")
    Long id,
    
    @JsonProperty("description")
    String description,
    
    @JsonProperty("destination_address")
    String destinationAddress,

    @JsonProperty("destination_latitude")
    Double destinationLatitude,

    @JsonProperty("destination_longitude")
    Double destinationLongitude,
    
    @JsonProperty("status")
    OrderStatus status,
    
    @JsonProperty("business")
    BusinessDTO business,
    
    @JsonProperty("rider")
    RiderDTO rider,
    
    @JsonProperty("amount")
    BigDecimal amount,
    
    @JsonProperty("creation_date")
    LocalDateTime creationDate,
    
    @JsonProperty("notes")
    String notes,
    
    @JsonProperty("client_phone")
    String clientPhone,
    
    @JsonProperty("estimated_ready_time")
    Instant estimatedReadyTime,
    
    @JsonProperty("payment_method")
    String paymentMethod,

    @JsonProperty("geocode_failed")
    Boolean geocodeFailed,

    @JsonProperty("incident_code")
    String incidentCode,

    @JsonProperty("incident_label")
    String incidentLabel,

    @JsonProperty("incident_notes")
    String incidentNotes,

    @JsonProperty("return_required")
    Boolean returnRequired,

    @JsonProperty("return_confirmed_at")
    LocalDateTime returnConfirmedAt,

    @JsonProperty("address_correction_deadline_at")
    LocalDateTime addressCorrectionDeadlineAt,

    @JsonProperty("merchant_remediation_deadline_at")
    LocalDateTime merchantRemediationDeadlineAt,

    @JsonProperty("merchant_closed_confirm_deadline_at")
    LocalDateTime merchantClosedConfirmDeadlineAt,

    @JsonProperty("return_marked_at_merchant_at")
    LocalDateTime returnMarkedAtMerchantAt
) {
    // DTO interno para Rider (solo id y name)
    public record RiderDTO(
        @JsonProperty("id")
        Long id,
        
        @JsonProperty("name")
        String name,

        @JsonProperty("phone")
        String phone
    ) {}
}
