package ar.edu.itba.backend.shifts.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Turnos / slots (spec 002). {@code defaultSlotDurationMinutes} es referencia documental;
 * la duración real la define cada slot ({@code start_time}–{@code end_time}).
 */
@ConfigurationProperties(prefix = "app.shifts")
public class ShiftsProperties {

    /** Duración típica sugerida al armar la grilla (minutos). */
    private int defaultSlotDurationMinutes = 120;

    /**
     * Si true, planning/auto-assign filtra por booking en slot actual (spec 004).
     * Spec 002: false por defecto.
     */
    private boolean enforceShiftOnAssign = false;

    public int getDefaultSlotDurationMinutes() {
        return defaultSlotDurationMinutes;
    }

    public void setDefaultSlotDurationMinutes(int defaultSlotDurationMinutes) {
        this.defaultSlotDurationMinutes = defaultSlotDurationMinutes;
    }

    public boolean isEnforceShiftOnAssign() {
        return enforceShiftOnAssign;
    }

    public void setEnforceShiftOnAssign(boolean enforceShiftOnAssign) {
        this.enforceShiftOnAssign = enforceShiftOnAssign;
    }
}
