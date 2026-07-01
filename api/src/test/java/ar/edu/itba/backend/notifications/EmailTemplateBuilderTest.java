package ar.edu.itba.backend.notifications;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class EmailTemplateBuilderTest {

    @Test
    void build_escapesHtmlInUserContent() {
        EmailTemplateBuilder.EmailMessage message = EmailTemplateBuilder.build(
            "Alerta <script>",
            "Notas con <b>html</b> & comillas \"'",
            List.of(EmailTemplateBuilder.detail("Campo", "<valor>")),
            null,
            "Ir",
            "https://example.com/?q=a&b=c",
            EmailTemplateBuilder.Tone.WARNING
        );

        assertTrue(message.html().contains("&lt;script&gt;"));
        assertTrue(message.html().contains("&lt;valor&gt;"));
        assertFalse(message.html().contains("<script>"));
        assertTrue(message.plainText().contains("Alerta <script>"));
    }

    @Test
    void build_includesBrandAndCta() {
        EmailTemplateBuilder.EmailMessage message = EmailTemplateBuilder.build(
            "Invitación",
            "Cuerpo del mail",
            List.of(EmailTemplateBuilder.detail("Pool", "Centro")),
            "Pie informativo",
            "Unirme",
            "https://deliverypool.test/join",
            EmailTemplateBuilder.Tone.INFO
        );

        assertTrue(message.html().contains("DeliveryPool"));
        assertTrue(message.html().contains("Unirme"));
        assertTrue(message.html().contains("https://deliverypool.test/join"));
        assertTrue(message.plainText().contains("Unirme: https://deliverypool.test/join"));
    }
}
