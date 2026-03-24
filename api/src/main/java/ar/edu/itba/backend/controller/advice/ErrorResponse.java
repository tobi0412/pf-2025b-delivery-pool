package ar.edu.itba.backend.controller.advice;

import java.time.LocalDateTime;

public record ErrorResponse(
    LocalDateTime timestamp,
    Integer status,
    String error,
    String message
) {
}
