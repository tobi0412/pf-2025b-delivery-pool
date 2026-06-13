package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashCompensationCycle;
import ar.edu.itba.backend.model.CashCompensationTransfer;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.AdminProfile;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.AdminProfileJpaDao;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Component
public class CashCompensationNotificationService {

    private final EmailService emailService;
    private final AdminProfileJpaDao adminProfileJpaDao;

    public CashCompensationNotificationService(EmailService emailService, AdminProfileJpaDao adminProfileJpaDao) {
        this.emailService = emailService;
        this.adminProfileJpaDao = adminProfileJpaDao;
    }

    public void notifyAdminMissingPayout(Pool pool) {
        AdminProfile admin = adminProfile(pool);
        if (admin == null || admin.getEmail() == null) {
            return;
        }
        emailService.sendCashCompensationAdminPayoutMissing(admin.getEmail(), pool.getName());
    }

    public void notifyCycleCreated(
        Pool pool,
        CashCompensationCycle cycle,
        List<CashCompensationTransfer> inbound,
        List<CashCompensationTransfer> outbound
    ) {
        AdminProfile admin = adminProfile(pool);
        String adminCbu = admin != null ? admin.getPayoutCbu() : null;
        String adminAlias = admin != null ? admin.getPayoutAlias() : null;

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

        if (admin != null && admin.getEmail() != null) {
            emailService.sendCashCompensationCycleSummary(
                admin.getEmail(),
                pool.getName(),
                cycle.getPeriodStart(),
                cycle.getPeriodEnd(),
                inbound.size(),
                outbound.size()
            );
        }
    }

    private AdminProfile adminProfile(Pool pool) {
        if (pool == null || pool.getAdminAuthUserId() == null) {
            return null;
        }
        return adminProfileJpaDao.findByAuthUserId(pool.getAdminAuthUserId()).orElse(null);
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
