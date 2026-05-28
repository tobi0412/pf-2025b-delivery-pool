package ar.edu.itba.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.cash-settlement")
public class CashSettlementProperties {

    /** Rechazos recientes que disparan auto-bloqueo (0 = deshabilitado). */
    private int autoBlockAfterRejects = 2;

    /** Ventana en días para contar rechazos. */
    private int rejectWindowDays = 7;

    private boolean overdueBlockEnabled = true;

    /** Horas sobre tope sin rendir antes de auto-bloqueo (red de seguridad). */
    private int overdueBlockHours = 24;

    /** Spec 023: gracia en próximo local antes de exclusión. */
    private boolean graceEnabled = true;

    /** Horas de gracia global si el pool no define override. */
    private int graceHours = 2;

    private boolean requireSettlementBeforePickupAtDueBusiness = true;

    private boolean reassignOnBlock = true;

    /** Intervalo del scheduler de gracia vencida (ms). */
    private long graceCheckIntervalMs = 60_000L;

    public int getAutoBlockAfterRejects() {
        return autoBlockAfterRejects;
    }

    public void setAutoBlockAfterRejects(int autoBlockAfterRejects) {
        this.autoBlockAfterRejects = autoBlockAfterRejects;
    }

    public int getRejectWindowDays() {
        return rejectWindowDays;
    }

    public void setRejectWindowDays(int rejectWindowDays) {
        this.rejectWindowDays = rejectWindowDays;
    }

    public boolean isOverdueBlockEnabled() {
        return overdueBlockEnabled;
    }

    public void setOverdueBlockEnabled(boolean overdueBlockEnabled) {
        this.overdueBlockEnabled = overdueBlockEnabled;
    }

    public int getOverdueBlockHours() {
        return overdueBlockHours;
    }

    public void setOverdueBlockHours(int overdueBlockHours) {
        this.overdueBlockHours = overdueBlockHours;
    }

    public boolean isGraceEnabled() {
        return graceEnabled;
    }

    public void setGraceEnabled(boolean graceEnabled) {
        this.graceEnabled = graceEnabled;
    }

    public int getGraceHours() {
        return graceHours;
    }

    public void setGraceHours(int graceHours) {
        this.graceHours = graceHours;
    }

    public boolean isRequireSettlementBeforePickupAtDueBusiness() {
        return requireSettlementBeforePickupAtDueBusiness;
    }

    public void setRequireSettlementBeforePickupAtDueBusiness(boolean requireSettlementBeforePickupAtDueBusiness) {
        this.requireSettlementBeforePickupAtDueBusiness = requireSettlementBeforePickupAtDueBusiness;
    }

    public boolean isReassignOnBlock() {
        return reassignOnBlock;
    }

    public void setReassignOnBlock(boolean reassignOnBlock) {
        this.reassignOnBlock = reassignOnBlock;
    }

    public long getGraceCheckIntervalMs() {
        return graceCheckIntervalMs;
    }

    public void setGraceCheckIntervalMs(long graceCheckIntervalMs) {
        this.graceCheckIntervalMs = graceCheckIntervalMs;
    }
}
