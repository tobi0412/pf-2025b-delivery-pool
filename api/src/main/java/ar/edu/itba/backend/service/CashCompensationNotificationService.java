package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashCompensationCycle;
import ar.edu.itba.backend.model.CashCompensationTransfer;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Component
public class CashCompensationNotificationService {

    private final EmailService emailService;
    private final BusinessJpaDao businessJpaDao;

    public CashCompensationNotificationService(EmailService emailService, BusinessJpaDao businessJpaDao) {
        this.emailService = emailService;
        this.businessJpaDao = businessJpaDao;
    }

    public void notifyAdminMissingPayout(Pool pool) {
        if (pool.getAdminBusinessId() == null) {
            return;
        }
        businessJpaDao.findById(pool.getAdminBusinessId())
            .ifPresent(admin -> emailService.sendCashCompensationAdminPayoutMissing(admin.getEmail(), pool.getName()));
    }

    public void notifyCycleCreated(
        Pool pool,
        CashCompensationCycle cycle,
        List<CashCompensationTransfer> inbound,
        List<CashCompensationTransfer> outbound
    ) {
        Business adminBusiness = pool.getAdminBusinessId() != null
            ? businessJpaDao.findById(pool.getAdminBusinessId()).orElse(null)
            : null;
        String adminCbu = adminBusiness != null ? adminBusiness.getPayoutCbu() : null;
        String adminAlias = adminBusiness != null ? adminBusiness.getPayoutAlias() : null;

        LocalDateTime deadline = cycle.getPeriodEnd().plusHours(
            pool.getDailyCompensationGraceHours() != null ? pool.getDailyCompensationGraceHours() : 24
        );

        for (CashCompensationTransfer transfer : inbound) {
            Business business = transfer.getBusiness();
            emailService.sendCashCompensationTransferRequired(
                business.getEmail(),
                business.getName(),
                pool.getName(),
                transfer.getAmount(),
                adminCbu,
                adminAlias,
                deadline
            );
        }

        if (adminBusiness != null && adminBusiness.getEmail() != null) {
            emailService.sendCashCompensationCycleSummary(
                adminBusiness.getEmail(),
                pool.getName(),
                cycle.getPeriodStart(),
                cycle.getPeriodEnd(),
                inbound.size(),
                outbound.size()
            );
        }
    }

    public void notifyOutboundPaid(Business business, Pool pool, BigDecimal amount) {
        emailService.sendCashCompensationOutboundPaid(
            business.getEmail(),
            business.getName(),
            pool.getName(),
            amount
        );
    }

    public void notifyProofRejected(
        Business business,
        Pool pool,
        BigDecimal amount,
        String rejectionReason
    ) {
        emailService.sendCashCompensationProofRejected(
            business.getEmail(),
            business.getName(),
            pool.getName(),
            amount,
            rejectionReason
        );
    }
}
