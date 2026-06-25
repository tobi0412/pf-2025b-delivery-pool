package ar.edu.itba.backend.metrics;

import java.time.LocalDateTime;

public record MetricsWindow(String type, LocalDateTime start, LocalDateTime end, Long liquidationId) {}
