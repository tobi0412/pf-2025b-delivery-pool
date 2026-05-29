package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.RiderCreateDTO;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.RiderService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class RiderDuplicateEmailIntegrationTest {

    @Autowired
    private RiderService riderService;

    @Autowired
    private RiderJpaDao riderDao;

    @Test
    void create_rejectsDuplicateEmail() {
        var dto = sample("dup-rider@test.local");
        riderService.create(dto);
        assertThrows(ConflictException.class, () -> riderService.create(dto));
    }

    private static RiderCreateDTO sample(String email) {
        return new RiderCreateDTO(
            "Test",
            "Rider",
            email,
            "+5491100000000",
            "12345678",
            VehicleType.MOTORCYCLE,
            "ABC123",
            true,
            null,
            null,
            null,
            null,
            null,
            "0170077120000004705445",
            null
        );
    }
}
