package ar.edu.itba.backend.dto;

public record BusinessCreateDTO(
    String name,
    String address,
    String email,
    String phone,
    Boolean active,
    Double latitude,
    Double longitude,
    Long poolId,
    String payoutCbu,
    String payoutAlias
) {
    public BusinessCreateDTO(String name, String address, String email, String phone) {
        this(name, address, email, phone, true, null, null, null, null, null);
    }
}
