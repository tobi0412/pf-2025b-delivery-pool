package ar.edu.itba.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.incidents")
public class IncidentProperties {

    private int addressCorrectionWindowMinutes = 5;
    private int merchantRemediationWindowMinutes = 10;
    private int clientAbsentMinWaitMinutes = 3;

    public int getAddressCorrectionWindowMinutes() {
        return addressCorrectionWindowMinutes;
    }

    public void setAddressCorrectionWindowMinutes(int addressCorrectionWindowMinutes) {
        this.addressCorrectionWindowMinutes = addressCorrectionWindowMinutes;
    }

    public int getMerchantRemediationWindowMinutes() {
        return merchantRemediationWindowMinutes;
    }

    public void setMerchantRemediationWindowMinutes(int merchantRemediationWindowMinutes) {
        this.merchantRemediationWindowMinutes = merchantRemediationWindowMinutes;
    }

    public int getClientAbsentMinWaitMinutes() {
        return clientAbsentMinWaitMinutes;
    }

    public void setClientAbsentMinWaitMinutes(int clientAbsentMinWaitMinutes) {
        this.clientAbsentMinWaitMinutes = clientAbsentMinWaitMinutes;
    }
}
