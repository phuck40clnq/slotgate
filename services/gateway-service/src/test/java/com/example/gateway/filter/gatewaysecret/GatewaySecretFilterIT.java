package com.example.gateway.filter.gatewaysecret;

import static org.assertj.core.api.Assertions.assertThat;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.example.gateway.common.constants.HeaderConstants;
import com.example.gateway.config.GatewaySecretProperties;
import com.example.gateway.support.DownstreamEcho;
import com.example.gateway.support.StudentFixtures;
import com.example.gateway.support.TokenIssuer;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@RequiredArgsConstructor
class GatewaySecretFilterIT {

    private static final DownstreamEcho DOWNSTREAM = DownstreamEcho.start(HeaderConstants.X_INTERNAL_GATEWAY_SECRET);
    private static final TokenIssuer ISSUER = TokenIssuer.start();

    private final TestRestTemplate rest;
    private final GatewaySecretProperties gatewaySecret;

    @DynamicPropertySource
    static void routeServicesToDownstreamEcho(DynamicPropertyRegistry registry) {
        registry.add("OAUTH_JWK_SET_URI", ISSUER::keySetUrl);
        registry.add("spring.cloud.discovery.client.simple.instances.auth-service[0].uri", DOWNSTREAM::url);
        registry.add("spring.cloud.discovery.client.simple.instances.seat-inventory-service[0].uri", DOWNSTREAM::url);
    }

    @AfterAll
    static void stopServers() {
        DOWNSTREAM.stop();
        ISSUER.stop();
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"/api/auth/login", "/api/seat-inventory/sections"})
    void addsSecretToEveryForwardedRequest(String path) {
        ResponseEntity<String> forwarded = get(path, withToken());

        assertThat(forwarded.getBody()).isEqualTo(gatewaySecret.value());
    }

    @Test
    void replacesSecretThatClientSends() {
        HttpHeaders headers = withToken();
        headers.set("x-internal-gateway-secret", "a-secret-that-the-client-made-up");

        ResponseEntity<String> forwarded = get("/api/seat-inventory/sections", headers);

        assertThat(forwarded.getBody()).isEqualTo(gatewaySecret.value());
    }

    @Test
    void neverSendsSecretToClient() {
        ResponseEntity<String> forwarded = get("/api/seat-inventory/sections", withToken());

        assertThat(forwarded.getHeaders()).doesNotContainKey(HeaderConstants.X_INTERNAL_GATEWAY_SECRET);
    }

    private ResponseEntity<String> get(String path, HttpHeaders headers) {
        return rest.exchange(path, HttpMethod.GET, new HttpEntity<>(headers), String.class);
    }

    private static HttpHeaders withToken() {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(ISSUER.issueFor(StudentFixtures.STUDENT_ID));
        return headers;
    }
}
