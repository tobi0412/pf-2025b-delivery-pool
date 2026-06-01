package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.PlanningRunSnapshot;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
public class PlanningRunSnapshotJpaDao {

    @PersistenceContext
    private EntityManager em;

    public void save(PlanningRunSnapshot snapshot) {
        em.persist(snapshot);
    }

    public Optional<PlanningWaitAggregate> aggregateBetween(long poolId, LocalDateTime start, LocalDateTime end) {
        Object[] row = (Object[]) em.createQuery(
                """
                SELECT
                  AVG(s.waitP50Minutes),
                  AVG(s.waitP95Minutes),
                  COUNT(s),
                  MAX(s.completedAt)
                FROM PlanningRunSnapshot s
                WHERE s.poolId = :pid
                  AND s.completedAt >= :start AND s.completedAt <= :end
                """
            )
            .setParameter("pid", poolId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();

        if (row == null || row[2] == null || ((Number) row[2]).longValue() == 0L) {
            return Optional.empty();
        }

        return Optional.of(
            new PlanningWaitAggregate(
                ((Number) row[0]).doubleValue(),
                ((Number) row[1]).doubleValue(),
                ((Number) row[2]).longValue(),
                (LocalDateTime) row[3]
            )
        );
    }

    public record PlanningWaitAggregate(
        double avgP50Minutes,
        double avgP95Minutes,
        long runsCount,
        LocalDateTime latestCompletedAt
    ) {}
}
