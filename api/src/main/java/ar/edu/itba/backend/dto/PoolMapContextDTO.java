package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public record PoolMapContextDTO(
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("locale_pins") List<PoolMapLocalePinDTO> localePins,
    @JsonProperty("stop_pins") List<PoolMapStopPinDTO> stopPins,
    @JsonProperty("rider_routes") List<PoolMapRiderRouteDTO> riderRoutes
) {}
