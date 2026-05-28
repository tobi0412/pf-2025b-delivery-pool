package ar.edu.itba.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.cash-compensation")
public class CashCompensationProperties {

    private boolean schedulerEnabled = true;
    private long schedulerFixedDelayMs = 60_000L;
    /** local | s3 | supabase (legacy) */
    private String storage = "local";
    private String s3Bucket = "";
    private String s3Region = "";
    private String supabaseUrl = "";
    private String supabaseServiceRoleKey = "";
    private String supabaseBucket = "cash-compensation-proofs";
    private long proofMaxBytes = 5_242_880L;
    private String localStoragePath = "";

    public boolean isSchedulerEnabled() {
        return schedulerEnabled;
    }

    public void setSchedulerEnabled(boolean schedulerEnabled) {
        this.schedulerEnabled = schedulerEnabled;
    }

    public long getSchedulerFixedDelayMs() {
        return schedulerFixedDelayMs;
    }

    public void setSchedulerFixedDelayMs(long schedulerFixedDelayMs) {
        this.schedulerFixedDelayMs = schedulerFixedDelayMs;
    }

    public String getStorage() {
        return storage;
    }

    public void setStorage(String storage) {
        this.storage = storage;
    }

    public String getS3Bucket() {
        return s3Bucket;
    }

    public void setS3Bucket(String s3Bucket) {
        this.s3Bucket = s3Bucket;
    }

    public String getS3Region() {
        return s3Region;
    }

    public void setS3Region(String s3Region) {
        this.s3Region = s3Region;
    }

    public String getSupabaseUrl() {
        return supabaseUrl;
    }

    public void setSupabaseUrl(String supabaseUrl) {
        this.supabaseUrl = supabaseUrl;
    }

    public String getSupabaseServiceRoleKey() {
        return supabaseServiceRoleKey;
    }

    public void setSupabaseServiceRoleKey(String supabaseServiceRoleKey) {
        this.supabaseServiceRoleKey = supabaseServiceRoleKey;
    }

    public String getSupabaseBucket() {
        return supabaseBucket;
    }

    public void setSupabaseBucket(String supabaseBucket) {
        this.supabaseBucket = supabaseBucket;
    }

    public long getProofMaxBytes() {
        return proofMaxBytes;
    }

    public void setProofMaxBytes(long proofMaxBytes) {
        this.proofMaxBytes = proofMaxBytes;
    }

    public String getLocalStoragePath() {
        return localStoragePath;
    }

    public void setLocalStoragePath(String localStoragePath) {
        this.localStoragePath = localStoragePath;
    }

    public boolean isSupabaseStorage() {
        return "supabase".equalsIgnoreCase(storage);
    }

    public boolean isS3Storage() {
        return "s3".equalsIgnoreCase(storage);
    }
}
