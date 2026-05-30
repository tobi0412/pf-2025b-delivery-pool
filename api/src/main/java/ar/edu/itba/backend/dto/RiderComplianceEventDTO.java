package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.ComplianceEventCode;
import ar.edu.itba.backend.model.RiderComplianceEvent;
import ar.edu.itba.backend.util.DisplayNames;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDateTime;

public record RiderComplianceEventDTO(
    Long id,
    @JsonProperty("rider_id") Long riderId,
    @JsonProperty("rider_name") String riderName,
    @JsonProperty("pool_id") Long poolId,
    ComplianceEventCode code,
    @JsonProperty("occurred_at") LocalDateTime occurredAt,
    @JsonProperty("metadata_json") String metadataJson
) {

    public static RiderComplianceEventDTO from(RiderComplianceEvent e) {
        return new RiderComplianceEventDTO(
            e.getId(),
            e.getRider().getId(),
            DisplayNames.rider(e.getRider()),
            e.getPool() != null ? e.getPool().getId() : null,
            e.getCode(),
            e.getOccurredAt(),
            e.getMetadataJson()
        );
    }
}
