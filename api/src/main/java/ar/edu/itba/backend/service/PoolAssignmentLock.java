package ar.edu.itba.backend.service;

import org.springframework.stereotype.Component;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Una corrida de planificación por pool a la vez (§6.4).
 */
@Component
public class PoolAssignmentLock {

    private final ConcurrentHashMap<Long, ReentrantLock> locks = new ConcurrentHashMap<>();

    public void runExclusive(long poolId, Runnable action) {
        ReentrantLock lock = locks.computeIfAbsent(poolId, id -> new ReentrantLock());
        lock.lock();
        try {
            action.run();
        } finally {
            lock.unlock();
        }
    }
}
