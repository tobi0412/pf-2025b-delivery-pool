package ar.edu.itba.backend.planning;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class BatchMinCostMatcherTest {

    @Test
    void assignsMinimumCostPairs() {
        double[][] cost = {
            { 10, 20 },
            { 15, 5 }
        };
        int[] assign = BatchMinCostMatcher.matchMinCost(cost, 2, 2);
        assertEquals(0, assign[0]);
        assertEquals(1, assign[1]);
    }
}
