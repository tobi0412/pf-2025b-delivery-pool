package ar.edu.itba.backend.model;

public enum IncidentCode {
    CLIENT_ABSENT,
    WRONG_ADDRESS,
    MERCHANT_CLOSED,
    ORDER_DAMAGED,
    RIDER_EMERGENCY;

    public String displayName() {
        return switch (this) {
            case CLIENT_ABSENT -> "Cliente ausente";
            case WRONG_ADDRESS -> "Dirección incorrecta";
            case MERCHANT_CLOSED -> "Comercio cerrado";
            case ORDER_DAMAGED -> "Pedido dañado";
            case RIDER_EMERGENCY -> "Emergencia del rider";
        };
    }
}
