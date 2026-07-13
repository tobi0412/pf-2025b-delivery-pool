package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessServicePaymentDTO;
import ar.edu.itba.backend.dto.CashBalancePreviewDTO;
import ar.edu.itba.backend.dto.RiderPayPreviewDTO;
import ar.edu.itba.backend.dto.RiderPayoutDTO;
import ar.edu.itba.backend.security.PoolAuthorization;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class LiquidationReadModelService {

    private final LiquidationAccessService liquidationAccessService;

    public LiquidationReadModelService(LiquidationAccessService liquidationAccessService) {
        this.liquidationAccessService = liquidationAccessService;
    }

    public RiderPayPreviewDTO riderPayForViewer(
        long poolId,
        RiderPayPreviewDTO full,
        Authentication authentication
    ) {
        PoolAuthorization poolAuthorization = liquidationAccessService.poolAuthorization();
        if (poolAuthorization.isRiderInPool(authentication, poolId)
            && !poolAuthorization.canViewPoolRoster(authentication, poolId)) {
            long riderId = liquidationAccessService.resolveMyRiderId(authentication);
            return new RiderPayPreviewDTO(
                full.poolId(),
                full.liquidationId(),
                full.periodStart(),
                full.periodEnd(),
                full.fleetTotalCost(),
                full.platformFeePeriod(),
                full.platformUsage(),
                full.poolTotalCost(),
                full.equalShareRatio(),
                full.reconciliationOk(),
                full.hourPolicy(),
                full.dynamicFallback(),
                full.preview(),
                full.riders().stream().filter(line -> line.riderId() != null && line.riderId() == riderId).toList(),
                List.of(),
                full.adjustments().stream().filter(line -> line.riderId() != null && line.riderId() == riderId).toList()
            );
        }
        return full;
    }

    public List<RiderPayoutDTO> riderPayoutsForViewer(
        long poolId,
        List<RiderPayoutDTO> full,
        Authentication authentication
    ) {
        PoolAuthorization poolAuthorization = liquidationAccessService.poolAuthorization();
        if (poolAuthorization.isRiderInPool(authentication, poolId)
            && !poolAuthorization.canViewPoolRoster(authentication, poolId)) {
            long riderId = liquidationAccessService.resolveMyRiderId(authentication);
            return full.stream().filter(p -> p.riderId() == riderId).toList();
        }
        return full;
    }

    public List<BusinessServicePaymentDTO> businessServicePaymentsForViewer(
        long poolId,
        List<BusinessServicePaymentDTO> full,
        Authentication authentication
    ) {
        PoolAuthorization poolAuthorization = liquidationAccessService.poolAuthorization();
        if (poolAuthorization.isPoolAdmin(authentication, poolId)) {
            return full;
        }
        List<Long> myBusinessIds = liquidationAccessService.resolveMyBusinessIds(authentication, poolId);
        return full.stream().filter(p -> myBusinessIds.contains(p.businessId())).toList();
    }

    public CashBalancePreviewDTO cashBalancesForViewer(
        long poolId,
        CashBalancePreviewDTO full,
        Authentication authentication
    ) {
        PoolAuthorization poolAuthorization = liquidationAccessService.poolAuthorization();
        if (poolAuthorization.isPoolAdmin(authentication, poolId)) {
            return full;
        }
        List<Long> myBusinessIds = liquidationAccessService.resolveMyBusinessIds(authentication, poolId);
        var filtered = full.lines().stream()
            .filter(line -> myBusinessIds.contains(line.businessId()))
            .toList();
        return new CashBalancePreviewDTO(
            full.poolId(),
            full.liquidationId(),
            full.periodStart(),
            full.periodEnd(),
            full.preview(),
            filtered,
            full.poolCashCollectedTotal(),
            full.poolCashSettledConfirmedTotal(),
            full.reconciliationOk()
        );
    }
}
