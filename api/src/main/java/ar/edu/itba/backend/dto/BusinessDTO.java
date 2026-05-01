package ar.edu.itba.backend.dto;

public record BusinessDTO(
        Long id,
        String name,
        String address,
        Boolean active,
        Long poolId
) {
}
