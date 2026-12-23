package com.example.auth.common.filter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Set;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import com.example.auth.common.error.ErrorResponse;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;

/**
 * Refuses every request that did not come through the gateway, which alone adds the shared secret (ADR-0021).
 * Without this check, whoever reaches the service could send any {@code X-Internal-User-Id} (CORE-12).
 */
// Runs right after RequestIdFilter, so a refused request also gets its request ID.
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
@Slf4j
public class GatewaySecretFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-Internal-Gateway-Secret";

    private static final int MIN_LENGTH = 32;
    private static final String HEALTH_PATH = "/actuator/health";
    // Health tells only whether the service is up, and the key set holds public keys. A hosting platform and an uptime
    // monitor read the first and the gateway reads the second, all without the secret.
    private static final Set<String> OPEN_PATHS = Set.of(HEALTH_PATH, "/oauth2/jwks");

    private final byte[] secret;
    private final ObjectMapper objectMapper;

    public GatewaySecretFilter(String secret, ObjectMapper objectMapper) {
        if (secret.length() < MIN_LENGTH) {
            throw new IllegalArgumentException("GATEWAY_SECRET must have at least " + MIN_LENGTH + " characters");
        }
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.objectMapper = objectMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String method = request.getMethod();
        String path = request.getRequestURI();
        // An uptime monitor checks health with HEAD, which gets the headers of a GET without its body.
        return (HttpMethod.GET.matches(method) && OPEN_PATHS.contains(path))
            || (HttpMethod.HEAD.matches(method) && HEALTH_PATH.equals(path));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (carriesSecret(request)) {
            chain.doFilter(request, response);
            return;
        }
        log.warn("Refused request that skipped the gateway: method={}, path={}",
            request.getMethod(), request.getRequestURI());
        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getOutputStream(), ErrorResponse.gatewayRequired());
    }

    private boolean carriesSecret(HttpServletRequest request) {
        String presented = request.getHeader(HEADER);
        // Compares in constant time, so the duration of an answer tells nothing about the secret.
        return presented != null && MessageDigest.isEqual(secret, presented.getBytes(StandardCharsets.UTF_8));
    }
}
