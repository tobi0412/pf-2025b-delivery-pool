package ar.edu.itba.backend.service.incident;

public enum IncidentOutcomeType {
    CANCEL_IMMEDIATE,
    RETURN_TO_MERCHANT,
    REASSIGN_READY,
    AWAIT_ADDRESS_FIX,
    AWAIT_MERCHANT_REMEDIATION,
    AWAIT_MERCHANT_CLOSED_CONFIRM
}
