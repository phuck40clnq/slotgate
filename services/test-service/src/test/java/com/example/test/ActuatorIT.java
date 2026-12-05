package com.example.test;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@RequiredArgsConstructor
class ActuatorIT {

    private final TestRestTemplate rest;

    @Test
    void servesHealth() {
        ResponseEntity<String> response = rest.getForEntity("/actuator/health", String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void servesMetrics() {
        ResponseEntity<MetricNames> response = rest.getForEntity("/actuator/metrics", MetricNames.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody().names()).contains("jvm.memory.used");
    }

    record MetricNames(List<String> names) {}
}
