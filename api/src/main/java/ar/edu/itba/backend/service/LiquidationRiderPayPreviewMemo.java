package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderPayPreviewDTO;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongFunction;

/**
 * Evita recalcular el preview en vivo del mismo período OPEN cuando el dashboard
 * dispara varios endpoints en paralelo (rider-pay, business-service-payments, rider-payouts).
 */
@Component
public class LiquidationRiderPayPreviewMemo {

    private static final long TTL_MS = 5_000;

    private record Entry(RiderPayPreviewDTO value, long expiresAtEpochMs) {}

    private final ConcurrentHashMap<Long, Entry> entries = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, Object> locks = new ConcurrentHashMap<>();

    public RiderPayPreviewDTO resolve(long liquidationId, LongFunction<RiderPayPreviewDTO> compute) {
        Optional<RiderPayPreviewDTO> cached = get(liquidationId);
        if (cached.isPresent()) {
            return cached.get();
        }

        Object lock = locks.computeIfAbsent(liquidationId, id -> new Object());
        synchronized (lock) {
            try {
                cached = get(liquidationId);
                if (cached.isPresent()) {
                    return cached.get();
                }
                RiderPayPreviewDTO computed = compute.apply(liquidationId);
                if (computed.preview()) {
                    put(liquidationId, computed);
                }
                return computed;
            } finally {
                locks.remove(liquidationId, lock);
            }
        }
    }

    public void invalidate(long liquidationId) {
        entries.remove(liquidationId);
    }

    private Optional<RiderPayPreviewDTO> get(long liquidationId) {
        Entry entry = entries.get(liquidationId);
        if (entry == null) {
            return Optional.empty();
        }
        if (System.currentTimeMillis() > entry.expiresAtEpochMs) {
            entries.remove(liquidationId, entry);
            return Optional.empty();
        }
        return Optional.of(entry.value);
    }

    private void put(long liquidationId, RiderPayPreviewDTO preview) {
        entries.put(liquidationId, new Entry(preview, System.currentTimeMillis() + TTL_MS));
    }
}
