package ar.edu.itba.backend.migration;

import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Component
public class SqlMigrationExecutor {

    public enum CommentMode {
        STRIP_LINE_COMMENTS,
        SKIP_STATEMENT_IF_STARTS_WITH_DASH
    }

    private final JdbcTemplate jdbcTemplate;

    public SqlMigrationExecutor(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void executeClasspathScript(String classpathRelativePath, CommentMode commentMode) {
        applySql(loadSql(classpathRelativePath), commentMode);
    }

    public void applySql(String sql, CommentMode commentMode) {
        if (commentMode == CommentMode.STRIP_LINE_COMMENTS) {
            applySqlStripLineComments(sql);
        } else {
            applySqlSkipDashStatements(sql);
        }
    }

    private void applySqlStripLineComments(String sql) {
        StringBuilder cleaned = new StringBuilder();
        for (String line : sql.split("\n")) {
            String trimmed = line.trim();
            if (trimmed.isEmpty() || trimmed.startsWith("--")) {
                continue;
            }
            cleaned.append(line).append('\n');
        }
        executeStatements(cleaned.toString());
    }

    private void applySqlSkipDashStatements(String sql) {
        for (String statement : sql.split(";")) {
            String trimmed = statement.trim();
            if (!trimmed.isEmpty() && !trimmed.startsWith("--")) {
                jdbcTemplate.execute(trimmed);
            }
        }
    }

    private void executeStatements(String sql) {
        for (String statement : sql.split(";")) {
            String trimmed = statement.trim();
            if (!trimmed.isEmpty()) {
                jdbcTemplate.execute(trimmed);
            }
        }
    }

    public static String loadSql(String classpathRelativePath) {
        try {
            return new ClassPathResource(classpathRelativePath).getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to load migration " + classpathRelativePath, e);
        }
    }
}
