package com.example.seatinventory.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

// The secret that the gateway shares with every service behind it (ADR-0021), read from GATEWAY_SECRET.
// GatewaySecretFilter checks its length, because an error while binding would write the value to the log.
@ConfigurationProperties(prefix = "gateway-secret")
@Validated
public record GatewaySecretProperties(String value) {

    @Override
    public String toString() {
        return "GatewaySecretProperties[value=hidden]";
    }
}
