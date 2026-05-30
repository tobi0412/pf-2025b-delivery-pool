package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolJoinPreviewDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInvitation;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.persistence.PoolInvitationJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
@Transactional(readOnly = true)
public class PoolInvitationService {

    private final PoolInvitationJpaDao poolInvitationJpaDao;

    public PoolInvitationService(PoolInvitationJpaDao poolInvitationJpaDao) {
        this.poolInvitationJpaDao = poolInvitationJpaDao;
    }

    public PoolInvitation requireByToken(String token) {
        return poolInvitationJpaDao.findByToken(token.trim()).orElseThrow(NotFoundException::new);
    }

    public void assertNotConsumed(PoolInvitation inv) {
        if (inv.getConsumedAt() != null) {
            throw new IllegalArgumentException("Esta invitación ya fue usada");
        }
    }

    public void assertNotExpired(PoolInvitation inv) {
        if (inv.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("La invitación venció");
        }
    }

    public PoolInvitation loadValidForPreview(String token) {
        PoolInvitation inv = requireByToken(token);
        assertNotConsumed(inv);
        assertNotExpired(inv);
        return inv;
    }

    public PoolJoinPreviewDTO preview(String token) {
        PoolInvitation inv = loadValidForPreview(token);
        Pool pool = inv.getPool();
        return new PoolJoinPreviewDTO(
            pool.getId(),
            pool.getName(),
            inv.getInviteeType().name(),
            pool.getTermsVersion(),
            pool.getTermsText()
        );
    }

    public PoolInvitation loadValidForBusinessJoin(String token) {
        PoolInvitation inv = loadValidForPreview(token);
        if (inv.getInviteeType() == PoolInviteeType.RIDER) {
            throw new IllegalArgumentException("Esta invitación es para repartidores; usá la app móvil.");
        }
        return inv;
    }

    public PoolInvitation loadValidForRiderJoin(String token) {
        PoolInvitation inv = loadValidForPreview(token);
        if (inv.getInviteeType() != PoolInviteeType.RIDER) {
            throw new IllegalArgumentException("Esta invitación es para comercios; usá el panel web.");
        }
        return inv;
    }

    @Transactional
    public void consume(PoolInvitation inv) {
        inv.setConsumedAt(LocalDateTime.now());
        poolInvitationJpaDao.merge(inv);
    }

    public boolean isActiveInvitationForPool(long poolId, String invitationToken, boolean requireRiderType) {
        if (invitationToken == null || invitationToken.isBlank()) {
            return false;
        }
        return poolInvitationJpaDao.findByToken(invitationToken.trim())
            .filter(inv -> inv.getPool().getId().equals(poolId))
            .filter(inv -> inv.getConsumedAt() == null)
            .filter(inv -> inv.getExpiresAt().isAfter(LocalDateTime.now()))
            .filter(inv -> !requireRiderType || inv.getInviteeType() == PoolInviteeType.RIDER)
            .isPresent();
    }
}
