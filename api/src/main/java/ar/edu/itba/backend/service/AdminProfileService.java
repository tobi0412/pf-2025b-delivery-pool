package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.AdminProfileDTO;
import ar.edu.itba.backend.dto.AdminProfilePatchDTO;
import ar.edu.itba.backend.dto.InternalAdminRegistrationDTO;
import ar.edu.itba.backend.dto.PayoutDetailsPatchDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.AdminProfile;
import ar.edu.itba.backend.persistence.AdminProfileJpaDao;
import ar.edu.itba.backend.util.PayoutCbuValidator;
import ar.edu.itba.backend.util.PayoutDetailsNormalizer;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class AdminProfileService {

    private final AdminProfileJpaDao adminProfileJpaDao;

    public AdminProfileService(AdminProfileJpaDao adminProfileJpaDao) {
        this.adminProfileJpaDao = adminProfileJpaDao;
    }

    @Transactional(readOnly = true)
    public AdminProfile getByAuthUserId(String authUserId) {
        return adminProfileJpaDao.findByAuthUserId(authUserId).orElseThrow(NotFoundException::new);
    }

    @Transactional(readOnly = true)
    public AdminProfileDTO getDtoByAuthUserId(String authUserId) {
        return toDto(getByAuthUserId(authUserId));
    }

    public AdminProfileDTO register(InternalAdminRegistrationDTO dto) {
        if (adminProfileJpaDao.findByAuthUserId(dto.supabaseUserId()).isPresent()) {
            throw new IllegalArgumentException("Ya existe un perfil admin para esta cuenta");
        }
        AdminProfile profile = new AdminProfile();
        profile.setAuthUserId(dto.supabaseUserId());
        profile.setEmail(dto.email());
        profile.setName(dto.name());
        profile.setPayoutCbu(PayoutDetailsNormalizer.requirePayoutCbu(dto.payoutCbu()));
        profile.setPayoutAlias(PayoutCbuValidator.normalizeAlias(dto.payoutAlias()));
        adminProfileJpaDao.create(profile);
        return toDto(profile);
    }

    public AdminProfileDTO patch(String authUserId, AdminProfilePatchDTO dto) {
        return patch(authUserId, null, dto);
    }

    public AdminProfileDTO patch(String authUserId, String email, AdminProfilePatchDTO dto) {
        AdminProfile profile = adminProfileJpaDao.findByAuthUserId(authUserId).orElseGet(() -> {
            AdminProfile created = new AdminProfile();
            created.setAuthUserId(authUserId);
            created.setEmail(email);
            return adminProfileJpaDao.create(created);
        });
        if (profile.getEmail() == null && email != null && !email.isBlank()) {
            profile.setEmail(email.trim());
        }
        if (dto.name() != null) {
            profile.setName(dto.name().trim());
        }
        if (dto.payoutCbu() != null) {
            PayoutDetailsNormalizer.applyPatch(
                new PayoutDetailsPatchDTO(dto.payoutCbu(), dto.payoutAlias()),
                profile::setPayoutCbu,
                profile::setPayoutAlias
            );
        } else if (dto.payoutAlias() != null) {
            profile.setPayoutAlias(PayoutCbuValidator.normalizeAlias(dto.payoutAlias()));
        }
        return toDto(profile);
    }

    public static AdminProfileDTO toDto(AdminProfile profile) {
        return new AdminProfileDTO(
            profile.getAuthUserId(),
            profile.getEmail(),
            profile.getName(),
            profile.getPayoutCbu(),
            profile.getPayoutAlias()
        );
    }
}
