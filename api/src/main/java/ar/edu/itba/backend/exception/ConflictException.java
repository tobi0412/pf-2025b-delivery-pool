package ar.edu.itba.backend.exception;

/**
 * Conflicto con reglas de negocio (HTTP 409), p. ej. asignación manual en pool con auto-assign.
 */
public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
