package ar.edu.itba.backend.dto;

public record BusinessDTO(
        Long id,
        String name,
        String address,
        String email,
        String phone,
        Boolean active,
        Long poolId,
        Double latitude,
        Double longitude,
        Double poolCenterLatitude,
        Double poolCenterLongitude,
        Integer poolOperationRadiusMeters,
        String payoutCbu,
        String payoutAlias
) {
}
