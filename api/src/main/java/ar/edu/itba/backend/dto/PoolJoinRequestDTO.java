package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDateTime;

public record PoolJoinRequestDTO(
    @JsonProperty("id") long id,
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("pool_name") String poolName,
    @JsonProperty("requester_type") String requesterType,
    @JsonProperty("requester_id") Long requesterId,
    @JsonProperty("requester_name") String requesterName,
    @JsonProperty("status") String status,
    @JsonProperty("message") String message,
    @JsonProperty("rejection_reason") String rejectionReason,
    @JsonProperty("distance_meters") Double distanceMeters,
    @JsonProperty("created_at") LocalDateTime createdAt,
    @JsonProperty("resolved_at") LocalDateTime resolvedAt,
    @JsonProperty("expires_at") LocalDateTime expiresAt
) {}
