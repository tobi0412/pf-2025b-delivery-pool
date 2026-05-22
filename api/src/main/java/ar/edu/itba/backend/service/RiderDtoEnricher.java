package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderDTO;
import ar.edu.itba.backend.dto.SettlementSuggestionDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.RiderDTOMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class RiderDtoEnricher {

    private final SettlementSuggestionService settlementSuggestionService;

    public RiderDtoEnricher(SettlementSuggestionService settlementSuggestionService) {
        this.settlementSuggestionService = settlementSuggestionService;
    }

    public RiderDTO enrich(Rider rider) {
        RiderDTO base = RiderDTOMapper.map(rider);
        if (!RiderCashBalanceHelper.isSettlementRequired(rider) || rider.getPool() == null) {
            return base;
        }
        try {
            SettlementSuggestionDTO suggestion = settlementSuggestionService.suggestForRider(rider.getId());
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
                suggestion.message(),
                suggestion.suggestedBusinessName(),
                base.payoutCbu(),
                base.payoutAlias()
            );
        } catch (NotFoundException e) {
            return base;
        }
    }
}
