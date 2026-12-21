package com.example.seatinventory.common.error;

import static com.example.seatinventory.support.SectionFixtures.SECTION_ID;
import static com.example.seatinventory.support.SectionFixtures.STUDENT_ID;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.UncheckedIOException;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.example.seatinventory.support.GatewayCaller;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

/**
 * Stops a PostgreSQL server of its own under the running service, so the other tests keep theirs.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Import(GatewayCaller.class)
@DirtiesContext
@RequiredArgsConstructor
class DatabaseUnavailableIT {

    private static final EmbeddedPostgres POSTGRES = startPostgres();

    private final TestRestTemplate rest;

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "postgres");
        registry.add("spring.datasource.hikari.connection-timeout", () -> "1000");
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
        "GET,  /api/v1/seat-inventory/sections",
        "POST, /api/v1/seat-inventory/sections/{sectionId}/holds"
    })
    void answersAsUnavailableWhileTheDatabaseIsDown(HttpMethod method, String path) throws IOException {
        POSTGRES.close();
        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Internal-User-Id", STUDENT_ID.toString());

        ResponseEntity<ErrorResponse> response =
            rest.exchange(path, method, new HttpEntity<>(headers), ErrorResponse.class, SECTION_ID);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(response.getBody().code()).isEqualTo("SERVICE_UNAVAILABLE");
    }

    private static EmbeddedPostgres startPostgres() {
        try {
            return EmbeddedPostgres.builder().start();
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }
}
