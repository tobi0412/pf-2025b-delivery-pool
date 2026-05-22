package ar.edu.itba.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "app.pool-discovery")
public class PoolDiscoveryProperties {

    private int requestExpiryDays = 7;

    public int getRequestExpiryDays() {
        return requestExpiryDays;
    }

    public void setRequestExpiryDays(int requestExpiryDays) {
        this.requestExpiryDays = requestExpiryDays;
    }
}
