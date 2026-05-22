package ar.edu.itba.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.cash-settlement")
public class CashSettlementProperties {

    /** Rechazos recientes que disparan auto-bloqueo (0 = deshabilitado). */
    private int autoBlockAfterRejects = 2;

    /** Ventana en días para contar rechazos. */
    private int rejectWindowDays = 7;

    private boolean overdueBlockEnabled = true;

    /** Horas sobre tope sin rendir antes de auto-bloqueo. */
    private int overdueBlockHours = 24;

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
}
