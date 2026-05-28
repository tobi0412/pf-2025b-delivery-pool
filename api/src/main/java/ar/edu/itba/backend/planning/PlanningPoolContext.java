package ar.edu.itba.backend.planning;

/**
 * Contexto geográfico y operativo del pool para pre-filtros (radio, geocerca).
 */
public record PlanningPoolContext(
    long poolId,
    Double centerLatitude,
    Double centerLongitude,
    Integer operationRadiusMeters
) {
    public boolean hasGeofence() {
        return centerLatitude != null && centerLongitude != null
            && operationRadiusMeters != null && operationRadiusMeters > 0;
    }
}
