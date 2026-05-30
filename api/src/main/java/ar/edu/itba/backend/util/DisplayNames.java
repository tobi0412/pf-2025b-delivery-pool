package ar.edu.itba.backend.util;

import ar.edu.itba.backend.model.Rider;

public final class DisplayNames {

    private DisplayNames() {
    }

    public static String rider(Rider rider) {
        if (rider == null) {
            return null;
        }
        String fn = rider.getFirstName() != null ? rider.getFirstName() : "";
        String sn = rider.getSurname() != null ? rider.getSurname() : "";
        String combined = (fn + " " + sn).trim();
        if (!combined.isEmpty()) {
            return combined;
        }
        return "Repartidor #" + rider.getId();
    }
}
