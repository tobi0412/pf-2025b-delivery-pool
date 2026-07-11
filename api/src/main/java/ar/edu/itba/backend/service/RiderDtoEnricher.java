package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderDTO;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.RiderDTOMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class RiderDtoEnricher {

    private final SettlementSuggestionService settlementSuggestionService;
    private final SettlementGraceService settlementGraceService;
    private final RiderAssignmentEligibilityService riderEligibilityService;

    public RiderDtoEnricher(
        SettlementSuggestionService settlementSuggestionService,
        SettlementGraceService settlementGraceService,
        RiderAssignmentEligibilityService riderEligibilityService
    ) {
        this.settlementSuggestionService = settlementSuggestionService;
        this.settlementGraceService = settlementGraceService;
        this.riderEligibilityService = riderEligibilityService;
    }

    public RiderDTO enrich(Rider rider) {
        return enrich(rider, RiderDTOMapper.map(rider));
    }

    public RiderDTO enrich(Rider rider, RiderDTO base) {
        RiderDTO withShift = withOnShift(base, rider);
        if (!RiderCashBalanceHelper.isSettlementRequired(rider) || rider.getPool() == null) {
            return withShift;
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
            withShift.id(),
            withShift.firstName(),
            withShift.surname(),
            withShift.email(),
            withShift.phone(),
            withShift.identification(),
            withShift.type(),
            withShift.licensePlate(),
            withShift.onShift(),
            withShift.active(),
            withShift.latitude(),
            withShift.longitude(),
            withShift.locationUpdatedAt(),
            withShift.poolId(),
            withShift.currentCashAmount(),
            withShift.cashLimit(),
            withShift.cashSettlementBlocked(),
            withShift.settlementRequired(),
            hintMessage,
            hintBusinessName,
            dueBusinessId,
            dueBusinessName,
            dueDeadline,
            withShift.payoutCbu(),
            withShift.payoutAlias(),
            withShift.poolJoinBlocked(),
            withShift.poolJoinBlockedReason()
        );
    }

    /**
     * Listados (mapa / admin): sin N+1 de check-in ni sugerencias de rendición.
     */
    public RiderDTO enrichForList(Rider rider, boolean onShift) {
        return withOnShiftFlag(RiderDTOMapper.map(rider), onShift);
    }

    public List<RiderDTO> enrichOnShiftList(List<Rider> riders) {
        return riders.stream().map(rider -> enrichForList(rider, true)).toList();
    }

    public List<RiderDTO> enrichList(List<Rider> riders) {
        Set<Long> onShiftIds = riderEligibilityService.findAllOnShift(LocalDateTime.now()).stream()
            .map(Rider::getId)
            .collect(Collectors.toSet());
        return riders.stream()
            .map(rider -> enrichForList(rider, onShiftIds.contains(rider.getId())))
            .toList();
    }

    private RiderDTO withOnShift(RiderDTO base, Rider rider) {
        boolean onShift = rider.getId() != null
            && riderEligibilityService.isOnShift(rider, LocalDateTime.now());
        return withOnShiftFlag(base, onShift);
    }

    private static RiderDTO withOnShiftFlag(RiderDTO base, boolean onShift) {
        return new RiderDTO(
            base.id(),
            base.firstName(),
            base.surname(),
            base.email(),
            base.phone(),
            base.identification(),
            base.type(),
            base.licensePlate(),
            onShift,
            base.active(),
            base.latitude(),
            base.longitude(),
            base.locationUpdatedAt(),
            base.poolId(),
            base.currentCashAmount(),
            base.cashLimit(),
            base.cashSettlementBlocked(),
            base.settlementRequired(),
            base.settlementHintMessage(),
            base.settlementHintBusinessName(),
            base.settlementDueBusinessId(),
            base.settlementDueBusinessName(),
            base.settlementDueDeadlineAt(),
            base.payoutCbu(),
            base.payoutAlias(),
            base.poolJoinBlocked(),
            base.poolJoinBlockedReason()
        );
    }
}
