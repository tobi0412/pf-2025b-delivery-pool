package ar.edu.itba.backend.notifications;

import java.util.List;
import java.util.Map;

/**
 * Cliente HTTP hacia Expo Push API (inyectable / mockeable en tests).
 */
public interface ExpoPushClient {

    void sendMessages(List<ExpoPushMessage> messages);

    record ExpoPushMessage(String to, String title, String body, Map<String, Object> data) {}
}
