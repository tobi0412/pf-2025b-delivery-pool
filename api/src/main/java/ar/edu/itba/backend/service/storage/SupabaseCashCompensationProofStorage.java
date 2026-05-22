package ar.edu.itba.backend.service.storage;

import ar.edu.itba.backend.config.CashCompensationProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Optional;

@Service
@ConditionalOnProperty(name = "app.cash-compensation.storage", havingValue = "supabase")
public class SupabaseCashCompensationProofStorage implements CashCompensationProofStorage {

    private final CashCompensationProperties properties;
    private final HttpClient httpClient = HttpClient.newHttpClient();

    public SupabaseCashCompensationProofStorage(CashCompensationProperties properties) {
        this.properties = properties;
    }

    @Override
    public StoredProof store(
        long poolId,
        long cycleId,
        long transferId,
        String originalFilename,
        String contentType,
        byte[] content
    ) {
        String objectPath = ProofStorageSupport.objectKey(poolId, cycleId, transferId, originalFilename, contentType);
        String url = baseUrl() + "/storage/v1/object/" + bucket() + "/" + encodePath(objectPath);
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
            .header("Authorization", "Bearer " + serviceRoleKey())
            .header("Content-Type", contentType != null ? contentType : "application/octet-stream")
            .header("x-upsert", "true")
            .PUT(HttpRequest.BodyPublishers.ofByteArray(content))
            .build();
        try {
            HttpResponse<Void> response = httpClient.send(request, HttpResponse.BodyHandlers.discarding());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new IllegalStateException("Supabase storage upload failed: HTTP " + response.statusCode());
            }
        } catch (IOException | InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("No se pudo subir el comprobante a Supabase", e);
        }
        return new StoredProof(objectPath, contentType, content);
    }

    @Override
    public Optional<StoredProof> read(String storageKey) {
        String url = baseUrl() + "/storage/v1/object/" + bucket() + "/" + encodePath(storageKey);
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
            .header("Authorization", "Bearer " + serviceRoleKey())
            .GET()
            .build();
        try {
            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() != 200) {
                return Optional.empty();
            }
            String contentType = response.headers().firstValue("Content-Type").orElse("application/octet-stream");
            return Optional.of(new StoredProof(storageKey, contentType, response.body()));
        } catch (IOException | InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        }
    }

    private String baseUrl() {
        String url = properties.getSupabaseUrl();
        if (url == null || url.isBlank()) {
            url = System.getenv("APP_SECURITY_SUPABASE_URL");
        }
        if (url == null || url.isBlank()) {
            url = System.getenv("NEXT_PUBLIC_SUPABASE_URL");
        }
        if (url == null || url.isBlank()) {
            throw new IllegalStateException("Supabase URL no configurada para storage");
        }
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    private String serviceRoleKey() {
        String key = properties.getSupabaseServiceRoleKey();
        if (key == null || key.isBlank()) {
            key = System.getenv("SUPABASE_SERVICE_ROLE_KEY");
        }
        if (key == null || key.isBlank()) {
            throw new IllegalStateException("Supabase service role key no configurada");
        }
        return key;
    }

    private String bucket() {
        return properties.getSupabaseBucket();
    }

    private static String encodePath(String path) {
        String[] parts = path.split("/");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            if (i > 0) {
                sb.append('/');
            }
            sb.append(URLEncoder.encode(parts[i], StandardCharsets.UTF_8).replace("+", "%20"));
        }
        return sb.toString();
    }
}
