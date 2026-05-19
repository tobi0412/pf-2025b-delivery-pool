package ar.edu.itba.backend.notifications;

import ar.edu.itba.backend.notifications.config.NotificationProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.List;

@Component
public class RestExpoPushClient implements ExpoPushClient {

    private static final Logger log = LoggerFactory.getLogger(RestExpoPushClient.class);
    private static final String EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

    private final NotificationProperties properties;
    private final RestClient http;
    private final ObjectMapper objectMapper;

    public RestExpoPushClient(NotificationProperties properties) {
        this.properties = properties;
        this.http = RestClient.create();
        this.objectMapper = new ObjectMapper();
    }

    @Override
    public void sendMessages(List<ExpoPushMessage> messages) {
        if (messages == null || messages.isEmpty()) {
            return;
        }
        ArrayNode body = objectMapper.createArrayNode();
        for (ExpoPushMessage msg : messages) {
            ObjectNode item = objectMapper.createObjectNode();
            item.put("to", msg.to());
            item.put("title", msg.title());
            item.put("body", msg.body());
            if (msg.data() != null && !msg.data().isEmpty()) {
                item.set("data", objectMapper.valueToTree(msg.data()));
            }
            body.add(item);
        }
        try {
            RestClient.RequestHeadersSpec<?> request = http.post().uri(EXPO_PUSH_URL).body(body);
            String token = properties.getExpoAccessToken();
            if (token != null && !token.isBlank()) {
                request = request.header("Authorization", "Bearer " + token.trim());
            }
            JsonNode response = request.retrieve().body(JsonNode.class);
            if (response != null && response.has("errors")) {
                log.warn("Expo push respondió con errors: {}", response.get("errors"));
            }
        } catch (Exception e) {
            log.warn("Falló envío Expo push ({} mensajes): {}", messages.size(), e.getMessage());
        }
    }
}
