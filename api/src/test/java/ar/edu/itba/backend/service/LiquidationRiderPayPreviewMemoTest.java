package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderPayPreviewDTO;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;

class LiquidationRiderPayPreviewMemoTest {

    @Test
    void resolve_reusesCachedPreviewWithinTtl() {
        LiquidationRiderPayPreviewMemo memo = new LiquidationRiderPayPreviewMemo();
        AtomicInteger computeCount = new AtomicInteger();

        RiderPayPreviewDTO preview = preview(7L, true);
        RiderPayPreviewDTO first = memo.resolve(7L, id -> {
            computeCount.incrementAndGet();
            return preview;
        });
        RiderPayPreviewDTO second = memo.resolve(7L, id -> {
            computeCount.incrementAndGet();
            return preview(7L, true);
        });

        assertSame(first, second);
        assertEquals(1, computeCount.get());
    }

    @Test
    void resolve_doesNotCacheClosedSnapshots() {
        LiquidationRiderPayPreviewMemo memo = new LiquidationRiderPayPreviewMemo();
        AtomicInteger computeCount = new AtomicInteger();

        memo.resolve(9L, id -> {
            computeCount.incrementAndGet();
            return preview(9L, false);
        });
        memo.resolve(9L, id -> {
            computeCount.incrementAndGet();
            return preview(9L, false);
        });

        assertEquals(2, computeCount.get());
    }

    @Test
    void invalidate_forcesRecompute() {
        LiquidationRiderPayPreviewMemo memo = new LiquidationRiderPayPreviewMemo();
        AtomicInteger computeCount = new AtomicInteger();

        memo.resolve(11L, id -> {
            computeCount.incrementAndGet();
            return preview(11L, true);
        });
        memo.invalidate(11L);
        memo.resolve(11L, id -> {
            computeCount.incrementAndGet();
            return preview(11L, true);
        });

        assertEquals(2, computeCount.get());
    }

    private static RiderPayPreviewDTO preview(long liquidationId, boolean livePreview) {
        return new RiderPayPreviewDTO(
            1L,
            liquidationId,
            LocalDateTime.parse("2026-06-09T00:00:00"),
            LocalDateTime.parse("2026-06-15T23:59:59"),
            BigDecimal.TEN,
            new BigDecimal("0.5000"),
            true,
            "H2_REAL_PRESENCE",
            null,
            livePreview,
            List.of(),
            List.of(),
            List.of()
        );
    }
}
