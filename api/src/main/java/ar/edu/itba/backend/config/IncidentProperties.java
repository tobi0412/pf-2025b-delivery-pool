package ar.edu.itba.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.incidents")
public class IncidentProperties {

    private int addressCorrectionWindowMinutes = 5;
    private int merchantRemediationWindowMinutes = 10;
    private int clientAbsentMinWaitMinutes = 3;
    private int merchantClosedConfirmWindowMinutes = 10;
    private int merchantClosedProximityMeters = 80;
    private java.math.BigDecimal falseMerchantClosedPenaltyAmount = new java.math.BigDecimal("500.00");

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

    public int getMerchantClosedConfirmWindowMinutes() {
        return merchantClosedConfirmWindowMinutes;
    }

    public void setMerchantClosedConfirmWindowMinutes(int merchantClosedConfirmWindowMinutes) {
        this.merchantClosedConfirmWindowMinutes = merchantClosedConfirmWindowMinutes;
    }

    public int getMerchantClosedProximityMeters() {
        return merchantClosedProximityMeters;
    }

    public void setMerchantClosedProximityMeters(int merchantClosedProximityMeters) {
        this.merchantClosedProximityMeters = merchantClosedProximityMeters;
    }

    public java.math.BigDecimal getFalseMerchantClosedPenaltyAmount() {
        return falseMerchantClosedPenaltyAmount;
    }

    public void setFalseMerchantClosedPenaltyAmount(java.math.BigDecimal falseMerchantClosedPenaltyAmount) {
        this.falseMerchantClosedPenaltyAmount = falseMerchantClosedPenaltyAmount;
    }
}
