package ar.edu.itba.backend.service.storage;

import ar.edu.itba.backend.config.CashCompensationProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

import java.util.Optional;

@Service
@ConditionalOnProperty(name = "app.cash-compensation.storage", havingValue = "s3")
public class S3CashCompensationProofStorage implements CashCompensationProofStorage {

    private final CashCompensationProperties properties;
    private final S3Client s3Client;

    public S3CashCompensationProofStorage(CashCompensationProperties properties) {
        this.properties = properties;
        this.s3Client = S3Client.builder()
            .region(Region.of(resolveRegion()))
            .build();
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
        String bucket = requireBucket();
        String key = ProofStorageSupport.objectKey(poolId, cycleId, transferId, originalFilename, contentType);
        String mime = contentType != null ? contentType : "application/octet-stream";
        try {
            s3Client.putObject(
                PutObjectRequest.builder()
                    .bucket(bucket)
                    .key(key)
                    .contentType(mime)
                    .build(),
                RequestBody.fromBytes(content)
            );
        } catch (S3Exception e) {
            throw new IllegalStateException("No se pudo subir el comprobante a S3: " + e.awsErrorDetails().errorMessage(), e);
        }
        return new StoredProof(key, mime, content);
    }

    @Override
    public Optional<StoredProof> read(String storageKey) {
        String bucket = requireBucket();
        try {
            var response = s3Client.getObject(
                GetObjectRequest.builder()
                    .bucket(bucket)
                    .key(storageKey)
                    .build()
            );
            byte[] bytes = response.readAllBytes();
            String contentType = response.response().contentType();
            return Optional.of(new StoredProof(
                storageKey,
                contentType != null ? contentType : "application/octet-stream",
                bytes
            ));
        } catch (NoSuchKeyException e) {
            return Optional.empty();
        } catch (S3Exception e) {
            if (e.statusCode() == 404) {
                return Optional.empty();
            }
            throw new IllegalStateException("No se pudo leer el comprobante de S3", e);
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo leer el comprobante de S3", e);
        }
    }

    private String requireBucket() {
        String bucket = properties.getS3Bucket();
        if (bucket == null || bucket.isBlank()) {
            throw new IllegalStateException("CASH_COMPENSATION_S3_BUCKET no configurado");
        }
        return bucket;
    }

    private String resolveRegion() {
        String region = properties.getS3Region();
        if (region == null || region.isBlank()) {
            region = System.getenv("AWS_REGION");
        }
        if (region == null || region.isBlank()) {
            region = System.getenv("AWS_DEFAULT_REGION");
        }
        return region != null && !region.isBlank() ? region : "us-east-1";
    }
}
