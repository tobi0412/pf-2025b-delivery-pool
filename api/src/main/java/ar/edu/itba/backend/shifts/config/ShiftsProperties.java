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

    /** Antelación mínima para cancelar sin marcar late_cancel (horas). */
    private int cancelNoticeHours = 24;

    /** Si true, permite cancelar dentro de la ventana registrando SHIFT_LATE_CANCEL. */
    private boolean allowLateCancel = true;

    /** Minutos antes del inicio del slot en que se permite check-in (spec 004). */
    private int checkInWindowMinutesBeforeStart = 15;

    /** Gracia tras inicio de slot antes de marcar NO_SHOW (spec 004). */
    private int noShowGraceMinutes = 10;

    /** Gracia desde la reserva si el turno ya había empezado (reserva tardía). */
    private int lateJoinGraceMinutes = 5;

    /** Check-in automático al reservar un turno ya en curso. */
    private boolean autoCheckInOnLateJoin = true;

    /** Slack al fin del slot para gates de planning (spec 013). */
    private int endSlackMinutes = 15;

    /** Limpia slots duplicados exactos al iniciar la aplicación. */
    private boolean cleanupDuplicatesOnStartup = true;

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

    public int getCancelNoticeHours() {
        return cancelNoticeHours;
    }

    public void setCancelNoticeHours(int cancelNoticeHours) {
        this.cancelNoticeHours = cancelNoticeHours;
    }

    public boolean isAllowLateCancel() {
        return allowLateCancel;
    }

    public void setAllowLateCancel(boolean allowLateCancel) {
        this.allowLateCancel = allowLateCancel;
    }

    public int getCheckInWindowMinutesBeforeStart() {
        return checkInWindowMinutesBeforeStart;
    }

    public void setCheckInWindowMinutesBeforeStart(int checkInWindowMinutesBeforeStart) {
        this.checkInWindowMinutesBeforeStart = checkInWindowMinutesBeforeStart;
    }

    public int getNoShowGraceMinutes() {
        return noShowGraceMinutes;
    }

    public void setNoShowGraceMinutes(int noShowGraceMinutes) {
        this.noShowGraceMinutes = noShowGraceMinutes;
    }

    public int getLateJoinGraceMinutes() {
        return lateJoinGraceMinutes;
    }

    public void setLateJoinGraceMinutes(int lateJoinGraceMinutes) {
        this.lateJoinGraceMinutes = lateJoinGraceMinutes;
    }

    public boolean isAutoCheckInOnLateJoin() {
        return autoCheckInOnLateJoin;
    }

    public void setAutoCheckInOnLateJoin(boolean autoCheckInOnLateJoin) {
        this.autoCheckInOnLateJoin = autoCheckInOnLateJoin;
    }

    public int getEndSlackMinutes() {
        return endSlackMinutes;
    }

    public void setEndSlackMinutes(int endSlackMinutes) {
        this.endSlackMinutes = endSlackMinutes;
    }

    public boolean isCleanupDuplicatesOnStartup() {
        return cleanupDuplicatesOnStartup;
    }

    public void setCleanupDuplicatesOnStartup(boolean cleanupDuplicatesOnStartup) {
        this.cleanupDuplicatesOnStartup = cleanupDuplicatesOnStartup;
    }
}
