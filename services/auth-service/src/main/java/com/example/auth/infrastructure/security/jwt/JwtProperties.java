package com.example.auth.infrastructure.security.jwt;

import java.util.List;
import java.util.Objects;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.core.io.Resource;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties(prefix = "app.security.jwt")
@Validated
public record JwtProperties(String issuer, long accessTokenExp, List<String> audiences, Resource privateKey,
        Resource publicKey) {

    public JwtProperties {
        Objects.requireNonNull(issuer, "issuer");
        Objects.requireNonNull(audiences, "audiences");
        Objects.requireNonNull(privateKey, "privateKey");
        Objects.requireNonNull(publicKey, "publicKey");
        audiences = List.copyOf(audiences);
        if (accessTokenExp <= 0) {
            throw new IllegalArgumentException("accessTokenExp must be positive: " + accessTokenExp);
        }
    }
}
