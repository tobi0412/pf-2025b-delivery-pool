package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.dto.RiderDTO;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.service.RiderCashBalanceHelper;
import ar.edu.itba.backend.util.CashDefaults;

import java.math.BigDecimal;

public class RiderDTOMapper {

    public static RiderDTO map(Rider rider) {
        Long poolId = rider.getPool() != null ? rider.getPool().getId() : null;
        return new RiderDTO(
            rider.getId(),
            rider.getFirstName(),
            rider.getSurname(),
            rider.getEmail(),
            rider.getPhone(),
            rider.getIdentification(),
            rider.getType(),
            rider.getLicensePlate(),
            false,
            rider.getActive(),
            rider.getLatitude(),
            rider.getLongitude(),
            rider.getLocationUpdatedAt(),
            poolId,
            rider.getCurrentCashAmount() != null ? rider.getCurrentCashAmount() : BigDecimal.ZERO,
            CashDefaults.effectiveRiderCashLimit(rider.getCashLimit()),
            rider.getCashSettlementBlocked() != null ? rider.getCashSettlementBlocked() : false,
            RiderCashBalanceHelper.isSettlementRequired(rider),
            null,
            null,
            null,
            null,
            null,
            rider.getPayoutCbu(),
            rider.getPayoutAlias(),
            rider.getPoolJoinBlocked() != null ? rider.getPoolJoinBlocked() : false,
            rider.getPoolJoinBlockedReason()
        );
    }
}
