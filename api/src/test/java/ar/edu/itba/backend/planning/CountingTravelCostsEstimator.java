package ar.edu.itba.backend.planning;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

/** Estimador de test que cuenta invocaciones (techo routing §8). */
final class CountingTravelCostsEstimator implements TravelCostsEstimator {

    private final TravelCostsEstimator delegate;
    private final AtomicInteger calls = new AtomicInteger();
    private final boolean countsTowardBudget;

    CountingTravelCostsEstimator(TravelCostsEstimator delegate, boolean countsTowardBudget) {
        this.delegate = delegate;
        this.countsTowardBudget = countsTowardBudget;
    }

    @Override
    public Optional<Double> estimateMeters(double fromLat, double fromLon, double toLat, double toLon) {
        calls.incrementAndGet();
        return delegate.estimateMeters(fromLat, fromLon, toLat, toLon);
    }

    @Override
    public boolean countsTowardRoutingBudget() {
        return countsTowardBudget;
    }

    int callCount() {
        return calls.get();
    }
}
