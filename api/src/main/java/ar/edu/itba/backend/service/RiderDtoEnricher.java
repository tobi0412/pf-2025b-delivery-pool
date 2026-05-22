package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderDTO;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.RiderDTOMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class RiderDtoEnricher {

    private final SettlementSuggestionService settlementSuggestionService;
    private final SettlementGraceService settlementGraceService;

    public RiderDtoEnricher(
        SettlementSuggestionService settlementSuggestionService,
        SettlementGraceService settlementGraceService
    ) {
        this.settlementSuggestionService = settlementSuggestionService;
        this.settlementGraceService = settlementGraceService;
    }

    public RiderDTO enrich(Rider rider) {
        RiderDTO base = RiderDTOMapper.map(rider);
        if (!RiderCashBalanceHelper.isSettlementRequired(rider) || rider.getPool() == null) {
            return base;
        }

        String dueBusinessName = settlementGraceService.resolveDueBusinessName(rider);
        Long dueBusinessId = rider.getSettlementDueBusinessId();
        var dueDeadline = rider.getSettlementDueDeadlineAt();

        String hintMessage = null;
        String hintBusinessName = dueBusinessName;

        if (settlementGraceService.isInSettlementDue(rider) && dueBusinessName != null) {
            hintMessage = "Rendí en " + dueBusinessName + " al próximo retiro";
        } else {
            try {
                var suggestion = settlementSuggestionService.suggestForRider(rider.getId());
                hintMessage = suggestion.message();
                hintBusinessName = suggestion.suggestedBusinessName();
                if (dueBusinessId == null) {
                    dueBusinessId = suggestion.suggestedBusinessId();
                }
            } catch (Exception ignored) {
                // Sin sugerencia disponible.
            }
        }

        return new RiderDTO(
            base.id(),
            base.firstName(),
            base.surname(),
            base.email(),
            base.phone(),
            base.identification(),
            base.type(),
            base.licensePlate(),
            base.available(),
            base.active(),
            base.latitude(),
            base.longitude(),
            base.locationUpdatedAt(),
            base.poolId(),
            base.currentCashAmount(),
            base.cashLimit(),
            base.cashSettlementBlocked(),
            base.settlementRequired(),
            hintMessage,
            hintBusinessName,
            dueBusinessId,
            dueBusinessName,
            dueDeadline,
            base.payoutCbu(),
            base.payoutAlias(),
            base.poolJoinBlocked(),
            base.poolJoinBlockedReason()
        );
    }
}
