package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.CashCompensationConfigDTO;
import ar.edu.itba.backend.dto.CashCompensationConfigPatchDTO;
import ar.edu.itba.backend.dto.CashCompensationCycleDTO;
import ar.edu.itba.backend.dto.CashCompensationReviewDTO;
import ar.edu.itba.backend.dto.CashCompensationTransferDTO;
import ar.edu.itba.backend.model.CashCompensationCycle;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.service.storage.CashCompensationProofStorage;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
@Transactional
public class CashCompensationService {

    private final CashCompensationCycleService cycleService;
    private final CashCompensationTransferService transferService;

    public CashCompensationService(
        CashCompensationCycleService cycleService,
        CashCompensationTransferService transferService
    ) {
        this.cycleService = cycleService;
        this.transferService = transferService;
    }

    @Transactional(readOnly = true)
    public CashCompensationConfigDTO getConfig(long poolId) {
        return cycleService.getConfig(poolId);
    }

    public CashCompensationConfigDTO patchConfig(long poolId, CashCompensationConfigPatchDTO patch) {
        return cycleService.patchConfig(poolId, patch);
    }

    public void closeDailyCycleIfDue(Pool pool) {
        cycleService.closeDailyCycleIfDue(pool);
    }

    public int catchUpMissedCycles(Pool pool) {
        return cycleService.catchUpMissedCycles(pool);
    }

    public int catchUpMissedCycles(long poolId) {
        return cycleService.catchUpMissedCycles(poolId);
    }

    public Optional<CashCompensationCycle> createCycleForPeriodEnd(Pool pool, LocalDateTime periodEnd) {
        return cycleService.createCycleForPeriodEnd(pool, periodEnd);
    }

    @Transactional(readOnly = true)
    public CashCompensationCycleDTO getCurrent(long poolId, Authentication authentication) {
        return cycleService.getCurrent(poolId, authentication);
    }

    @Transactional(readOnly = true)
    public List<CashCompensationCycleDTO> listCycles(long poolId, Authentication authentication) {
        return cycleService.listCycles(poolId, authentication);
    }

    @Transactional(readOnly = true)
    public CashCompensationCycleDTO getCycle(long poolId, long cycleId, Authentication authentication) {
        return cycleService.getCycle(poolId, cycleId, authentication);
    }

    @Transactional(readOnly = true)
    public CashCompensationCycleDTO getMatrix(long poolId, long cycleId, Authentication authentication) {
        return cycleService.getMatrix(poolId, cycleId, authentication);
    }

    public CashCompensationTransferDTO uploadProof(long transferId, MultipartFile file, Authentication authentication) {
        return transferService.uploadProof(transferId, file, authentication);
    }

    @Transactional(readOnly = true)
    public CashCompensationProofStorage.StoredProof downloadProof(long transferId, Authentication authentication) {
        return transferService.downloadProof(transferId, authentication);
    }

    public CashCompensationTransferDTO submitPayment(long transferId, Authentication authentication) {
        return transferService.submitPayment(transferId, authentication);
    }

    public CashCompensationTransferDTO reviewTransfer(
        long transferId,
        CashCompensationReviewDTO review,
        Authentication authentication
    ) {
        return transferService.reviewTransfer(transferId, review, authentication);
    }

    public CashCompensationCycleDTO closeCycle(long poolId, long cycleId, Authentication authentication) {
        return cycleService.closeCycle(poolId, cycleId, authentication);
    }

    public CashCompensationCycleDTO forceCloseCycle(long poolId, long cycleId, Authentication authentication) {
        return cycleService.forceCloseCycle(poolId, cycleId, authentication);
    }
}
