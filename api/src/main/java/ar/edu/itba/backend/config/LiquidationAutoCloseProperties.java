package ar.edu.itba.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "app.liquidation.auto-close")
public class LiquidationAutoCloseProperties {

    private boolean enabled = false;
    /** Cron Spring: default lunes 00:05 (Argentina depende del TZ del servidor). */
    private String cron = "0 5 0 * * MON";

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getCron() {
        return cron;
    }

    public void setCron(String cron) {
        this.cron = cron;
    }
}
