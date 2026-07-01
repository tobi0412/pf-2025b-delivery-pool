package ar.edu.itba.backend.notifications;

import java.util.List;
import java.util.Objects;

public final class EmailTemplateBuilder {

    public enum Tone {
        INFO("#5B21B6", "#EDE9FE"),
        SUCCESS("#059669", "#D1FAE5"),
        WARNING("#D97706", "#FEF3C7"),
        DANGER("#DC2626", "#FEE2E2");

        private final String accent;
        private final String badgeBackground;

        Tone(String accent, String badgeBackground) {
            this.accent = accent;
            this.badgeBackground = badgeBackground;
        }

        String accent() {
            return accent;
        }

        String badgeBackground() {
            return badgeBackground;
        }
    }

    public record Detail(String label, String value) {}

    public record EmailMessage(String plainText, String html) {}

    private static final String BRAND_NAME = "DeliveryPool";
    private static final String PRIMARY = "#5B21B6";
    private static final String ACCENT = "#EA580C";
    private static final String BACKGROUND = "#F1F5F9";
    private static final String CARD = "#FFFFFF";
    private static final String TEXT = "#0F172A";
    private static final String MUTED = "#64748B";
    private static final String BORDER = "#E2E8F0";

    private EmailTemplateBuilder() {}

    public static Detail detail(String label, String value) {
        return new Detail(label, value);
    }

    public static EmailMessage build(
        String headline,
        String body,
        List<Detail> details,
        String footnote,
        String ctaLabel,
        String ctaUrl,
        Tone tone
    ) {
        Tone resolvedTone = tone != null ? tone : Tone.INFO;
        List<Detail> safeDetails = details != null ? details : List.of();
        String safeHeadline = nullToEmpty(headline);
        String safeBody = nullToEmpty(body);
        String safeFootnote = nullToEmpty(footnote);
        String safeCtaLabel = nullToEmpty(ctaLabel);
        String safeCtaUrl = nullToEmpty(ctaUrl);

        String plainText = buildPlainText(safeHeadline, safeBody, safeDetails, safeFootnote, safeCtaLabel, safeCtaUrl);
        String html = buildHtml(safeHeadline, safeBody, safeDetails, safeFootnote, safeCtaLabel, safeCtaUrl, resolvedTone);
        return new EmailMessage(plainText, html);
    }

    private static String buildPlainText(
        String headline,
        String body,
        List<Detail> details,
        String footnote,
        String ctaLabel,
        String ctaUrl
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append(BRAND_NAME).append("\n\n");
        sb.append(headline).append("\n\n");
        if (!body.isBlank()) {
            sb.append(body).append("\n\n");
        }
        for (Detail detail : details) {
            if (detail == null) {
                continue;
            }
            String label = nullToEmpty(detail.label());
            String value = nullToEmpty(detail.value());
            if (label.isBlank() && value.isBlank()) {
                continue;
            }
            sb.append(label).append(": ").append(value).append('\n');
        }
        if (!details.isEmpty()) {
            sb.append('\n');
        }
        if (!ctaLabel.isBlank() && !ctaUrl.isBlank()) {
            sb.append(ctaLabel).append(": ").append(ctaUrl).append("\n\n");
        }
        if (!footnote.isBlank()) {
            sb.append(footnote).append("\n\n");
        }
        sb.append("— ").append(BRAND_NAME);
        return sb.toString().trim();
    }

    private static String buildHtml(
        String headline,
        String body,
        List<Detail> details,
        String footnote,
        String ctaLabel,
        String ctaUrl,
        Tone tone
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append("<!DOCTYPE html><html lang=\"es\"><head><meta charset=\"UTF-8\">");
        sb.append("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">");
        sb.append("<title>").append(escape(headline)).append("</title></head>");
        sb.append("<body style=\"margin:0;padding:0;background:").append(BACKGROUND).append(";");
        sb.append("font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:").append(TEXT).append(";\">");
        sb.append("<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background:")
            .append(BACKGROUND)
            .append(";padding:32px 16px;\"><tr><td align=\"center\">");
        sb.append("<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\"");
        sb.append(" style=\"max-width:560px;background:").append(CARD).append(";border-radius:16px;");
        sb.append("overflow:hidden;border:1px solid ").append(BORDER).append(";box-shadow:0 8px 24px rgba(15,23,42,0.08);\">");

        sb.append("<tr><td style=\"background:linear-gradient(135deg,").append(PRIMARY).append(" 0%,#7C3AED 100%);");
        sb.append("padding:28px 32px;text-align:left;\">");
        sb.append("<div style=\"font-size:13px;letter-spacing:0.08em;text-transform:uppercase;");
        sb.append("color:rgba(255,255,255,0.85);font-weight:600;\">").append(BRAND_NAME).append("</div>");
        sb.append("<div style=\"font-size:24px;line-height:1.3;font-weight:700;color:#FFFFFF;margin-top:8px;\">");
        sb.append(escape(headline)).append("</div></td></tr>");

        sb.append("<tr><td style=\"padding:32px;\">");
        sb.append("<div style=\"display:inline-block;padding:6px 12px;border-radius:999px;font-size:12px;");
        sb.append("font-weight:700;color:").append(tone.accent()).append(";background:").append(tone.badgeBackground());
        sb.append(";margin-bottom:20px;\">").append(toneLabel(tone)).append("</div>");

        if (!body.isBlank()) {
            sb.append("<p style=\"margin:0 0 24px;font-size:16px;line-height:1.6;color:").append(TEXT).append(";\">");
            sb.append(formatBodyHtml(body)).append("</p>");
        }

        if (!details.isEmpty()) {
            sb.append("<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\"");
            sb.append(" style=\"border:1px solid ").append(BORDER).append(";border-radius:12px;overflow:hidden;margin-bottom:24px;\">");
            for (int i = 0; i < details.size(); i++) {
                Detail detail = details.get(i);
                if (detail == null) {
                    continue;
                }
                String label = nullToEmpty(detail.label());
                String value = nullToEmpty(detail.value());
                if (label.isBlank() && value.isBlank()) {
                    continue;
                }
                String rowBackground = i % 2 == 0 ? "#F8FAFC" : CARD;
                sb.append("<tr><td style=\"padding:14px 16px;background:").append(rowBackground).append(";");
                sb.append("border-bottom:1px solid ").append(BORDER).append(";width:38%;\">");
                sb.append("<span style=\"font-size:13px;font-weight:600;color:").append(MUTED).append(";\">");
                sb.append(escape(label)).append("</span></td>");
                sb.append("<td style=\"padding:14px 16px;background:").append(rowBackground).append(";");
                sb.append("border-bottom:1px solid ").append(BORDER).append(";font-size:15px;font-weight:600;color:")
                    .append(TEXT).append(";\">");
                sb.append(escape(value)).append("</td></tr>");
            }
            sb.append("</table>");
        }

        if (!ctaLabel.isBlank() && !ctaUrl.isBlank()) {
            sb.append("<table role=\"presentation\" cellspacing=\"0\" cellpadding=\"0\" style=\"margin:0 0 24px;\"><tr><td>");
            sb.append("<a href=\"").append(escapeAttribute(ctaUrl)).append("\"");
            sb.append(" style=\"display:inline-block;background:linear-gradient(135deg,").append(ACCENT).append(" 0%,#F97316 100%);");
            sb.append("color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:14px 28px;");
            sb.append("border-radius:10px;box-shadow:0 4px 14px rgba(234,88,12,0.35);\">");
            sb.append(escape(ctaLabel)).append("</a></td></tr></table>");
        }

        if (!footnote.isBlank()) {
            sb.append("<p style=\"margin:0;font-size:14px;line-height:1.6;color:").append(MUTED).append(";\">");
            sb.append(formatBodyHtml(footnote)).append("</p>");
        }

        sb.append("</td></tr>");
        sb.append("<tr><td style=\"padding:20px 32px;background:#F8FAFC;border-top:1px solid ").append(BORDER).append(";");
        sb.append("text-align:center;font-size:12px;line-height:1.5;color:").append(MUTED).append(";\">");
        sb.append("Este mensaje fue enviado automáticamente por ").append(BRAND_NAME).append(".<br>");
        sb.append("No respondas a este correo.</td></tr>");
        sb.append("</table></td></tr></table></body></html>");
        return sb.toString();
    }

    private static String toneLabel(Tone tone) {
        return switch (tone) {
            case INFO -> "Información";
            case SUCCESS -> "Confirmación";
            case WARNING -> "Atención requerida";
            case DANGER -> "Acción urgente";
        };
    }

    private static String formatBodyHtml(String body) {
        return escape(body).replace("\n", "<br>");
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }

    static String escape(String value) {
        if (value == null || value.isEmpty()) {
            return "";
        }
        StringBuilder sb = new StringBuilder(value.length());
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '&' -> sb.append("&amp;");
                case '<' -> sb.append("&lt;");
                case '>' -> sb.append("&gt;");
                case '"' -> sb.append("&quot;");
                case '\'' -> sb.append("&#39;");
                default -> sb.append(c);
            }
        }
        return sb.toString();
    }

    private static String escapeAttribute(String value) {
        return escape(Objects.requireNonNullElse(value, ""));
    }
}
