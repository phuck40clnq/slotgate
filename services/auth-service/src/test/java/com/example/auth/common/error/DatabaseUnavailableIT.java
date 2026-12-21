package com.example.auth.common.error;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.util.Map;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.example.auth.support.GatewayCaller;
import com.example.auth.support.SigningKeyFiles;

/**
 * Stops a PostgreSQL server of its own under the running service, so the other tests keep theirs.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Import(GatewayCaller.class)
@DirtiesContext
@RequiredArgsConstructor
class DatabaseUnavailableIT {

    private static EmbeddedPostgres postgres;

    private final TestRestTemplate rest;

    @DynamicPropertySource
    static void datasourceAndSigningKeys(DynamicPropertyRegistry registry) throws IOException {
        postgres = EmbeddedPostgres.builder().start();
        SigningKeyFiles signingKeys = SigningKeyFiles.generate();
        registry.add("spring.datasource.url", () -> postgres.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "postgres");
        registry.add("spring.datasource.hikari.connection-timeout", () -> "1000");
        registry.add("app.security.jwt.private-key", signingKeys::privateKeyLocation);
        registry.add("app.security.jwt.public-key", signingKeys::publicKeyLocation);
    }

    @Test
    void answersATicketRequestAsUnavailableWhileTheDatabaseIsDown() throws IOException {
        postgres.close();

        ResponseEntity<ErrorResponse> response = rest.postForEntity("/api/v1/auth/student-tickets",
            Map.of("studentId", "7f1c2a4e-3b5d-4e6f-8a9b-0c1d2e3f4a5b"), ErrorResponse.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(response.getBody().code()).isEqualTo("SERVICE_UNAVAILABLE");
    }
}
