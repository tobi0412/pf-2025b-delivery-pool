package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.service.ShiftReservationService;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ShiftAutoCheckoutScheduler {

    private static final Logger log = LoggerFactory.getLogger(ShiftAutoCheckoutScheduler.class);

    private final ShiftReservationService shiftReservationService;

    public ShiftAutoCheckoutScheduler(ShiftReservationService shiftReservationService) {
        this.shiftReservationService = shiftReservationService;
    }

    @Scheduled(fixedDelayString = "${app.shifts.auto-checkout-interval-ms:60000}")
    @SchedulerLock(name = "shiftAutoCheckout", lockAtMostFor = "2m")
    public void closeEndedOccurrences() {
        int closed = shiftReservationService.closeEndedOccurrences();
        if (closed > 0) {
            log.info("shift_auto_checkout closed={}", closed);
        }
    }
}
