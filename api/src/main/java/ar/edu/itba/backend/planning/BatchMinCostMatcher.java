package ar.edu.itba.backend.planning;

/**
 * Emparejamiento bipartito de costo mínimo (algoritmo húngaro) para una ronda del batch.
 */
public final class BatchMinCostMatcher {

    private static final double INFEASIBLE = 1e15;

    private BatchMinCostMatcher() {
    }

    /**
     * @param cost matriz {@code riders × shipments}; use {@link #INFEASIBLE} o {@code Double.POSITIVE_INFINITY} si no aplica
     * @return {@code assignment[riderIndex] = shipmentIndex} o {@code -1} si el rider queda sin pedido en esta ronda
     */
    public static int[] matchMinCost(double[][] cost, int riders, int shipments) {
        if (riders == 0 || shipments == 0) {
            return new int[riders];
        }
        int n = Math.max(riders, shipments);
        double[][] a = new double[n][n];
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) {
                if (i < riders && j < shipments) {
                    double v = cost[i][j];
                    a[i][j] = (v >= INFEASIBLE / 2 || Double.isInfinite(v)) ? INFEASIBLE : v;
                } else {
                    a[i][j] = INFEASIBLE;
                }
            }
        }
        int[] colToRow = hungarian(a, n);
        int[] result = new int[riders];
        java.util.Arrays.fill(result, -1);
        for (int j = 0; j < shipments; j++) {
            int i = colToRow[j];
            if (i >= 0 && i < riders && j < shipments && a[i][j] < INFEASIBLE / 2) {
                result[i] = j;
            }
        }
        return result;
    }

    /** @return para cada columna {@code j}, fila asignada o {@code -1} */
    private static int[] hungarian(double[][] a, int n) {
        double[] u = new double[n + 1];
        double[] v = new double[n + 1];
        int[] p = new int[n + 1];
        int[] way = new int[n + 1];

        for (int i = 1; i <= n; i++) {
            p[0] = i;
            int j0 = 0;
            double[] minv = new double[n + 1];
            boolean[] used = new boolean[n + 1];
            java.util.Arrays.fill(minv, Double.POSITIVE_INFINITY);
            java.util.Arrays.fill(used, false);
            do {
                used[j0] = true;
                int i0 = p[j0];
                double delta = Double.POSITIVE_INFINITY;
                int j1 = 0;
                for (int j = 1; j <= n; j++) {
                    if (!used[j]) {
                        double cur = a[i0 - 1][j - 1] - u[i0] - v[j];
                        if (cur < minv[j]) {
                            minv[j] = cur;
                            way[j] = j0;
                        }
                        if (minv[j] < delta) {
                            delta = minv[j];
                            j1 = j;
                        }
                    }
                }
                for (int j = 0; j <= n; j++) {
                    if (used[j]) {
                        u[p[j]] += delta;
                        v[j] -= delta;
                    } else {
                        minv[j] -= delta;
                    }
                }
                j0 = j1;
            } while (p[j0] != 0);
            do {
                int j1 = way[j0];
                p[j0] = p[j1];
                j0 = j1;
            } while (j0 != 0);
        }

        int[] colToRow = new int[n];
        java.util.Arrays.fill(colToRow, -1);
        for (int j = 1; j <= n; j++) {
            if (p[j] > 0) {
                colToRow[j - 1] = p[j] - 1;
            }
        }
        return colToRow;
    }
}
