package ar.edu.itba.backend.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Una corrida de planificación por pool a la vez (§6.4), también entre réplicas ECS.
 */
@Component
public class PoolAssignmentLock {

    private static final Logger log = LoggerFactory.getLogger(PoolAssignmentLock.class);

    static final long LOCK_NAMESPACE = 783_947L;

    private final JdbcTemplate jdbcTemplate;
    private final boolean usePostgresAdvisoryLock;
    private final ConcurrentHashMap<Long, ReentrantLock> localLocks = new ConcurrentHashMap<>();

    public PoolAssignmentLock(JdbcTemplate jdbcTemplate, DataSource dataSource) {
        this.jdbcTemplate = jdbcTemplate;
        this.usePostgresAdvisoryLock = isPostgreSQL(dataSource);
    }

    public void runExclusive(long poolId, Runnable action) {
        if (usePostgresAdvisoryLock) {
            runWithPostgresAdvisoryLock(poolId, action);
        } else {
            runWithLocalLock(poolId, action);
        }
    }

    private void runWithPostgresAdvisoryLock(long poolId, Runnable action) {
        jdbcTemplate.execute((ConnectionCallback<Void>) conn -> {
            long key = advisoryKey(poolId);
            if (!tryXactLock(conn, key)) {
                log.info("planning_lock_skip pool={} reason=busy", poolId);
                return null;
            }
            action.run();
            return null;
        });
    }

    private void runWithLocalLock(long poolId, Runnable action) {
        ReentrantLock lock = localLocks.computeIfAbsent(poolId, id -> new ReentrantLock());
        lock.lock();
        try {
            action.run();
        } finally {
            lock.unlock();
        }
    }

    static long advisoryKey(long poolId) {
        return LOCK_NAMESPACE * 1_000_000_000L + poolId;
    }

    private static boolean tryXactLock(Connection conn, long key) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement("SELECT pg_try_advisory_xact_lock(?)")) {
            ps.setLong(1, key);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() && rs.getBoolean(1);
            }
        }
    }

    private static boolean isPostgreSQL(DataSource dataSource) {
        try (Connection conn = dataSource.getConnection()) {
            return "PostgreSQL".equalsIgnoreCase(conn.getMetaData().getDatabaseProductName());
        } catch (SQLException e) {
            return false;
        }
    }
}
