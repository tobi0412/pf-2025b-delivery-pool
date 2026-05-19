package ar.edu.itba.backend.notifications.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.notifications")
public class NotificationProperties {

    /** Expo access token (opcional; mejora límites en producción). */
    private String expoAccessToken = "";

    /** Base URL del panel web para links de invitación comercio. */
    private String webBaseUrl = "http://localhost:3000";

    /** Path o URL base para unirse como rider (app / deep link). */
    private String riderJoinBaseUrl = "deliverypool://join-pool";

    public String getExpoAccessToken() {
        return expoAccessToken;
    }

    public void setExpoAccessToken(String expoAccessToken) {
        this.expoAccessToken = expoAccessToken;
    }

    public String getWebBaseUrl() {
        return webBaseUrl;
    }

    public void setWebBaseUrl(String webBaseUrl) {
        this.webBaseUrl = webBaseUrl;
    }

    public String getRiderJoinBaseUrl() {
        return riderJoinBaseUrl;
    }

    public void setRiderJoinBaseUrl(String riderJoinBaseUrl) {
        this.riderJoinBaseUrl = riderJoinBaseUrl;
    }
}
