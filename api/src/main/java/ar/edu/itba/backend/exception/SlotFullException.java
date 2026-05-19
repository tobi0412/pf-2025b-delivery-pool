package ar.edu.itba.backend.exception;

/** Cupo del slot agotado para la fecha (HTTP 409, código SLOT_FULL). */
public class SlotFullException extends ConflictException {

    public SlotFullException() {
        super("SLOT_FULL");
    }
}
