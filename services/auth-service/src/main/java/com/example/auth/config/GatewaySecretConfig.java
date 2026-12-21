package com.example.auth.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.example.auth.common.filter.GatewaySecretFilter;
import com.fasterxml.jackson.databind.ObjectMapper;

@Configuration
// An API key command starts no web server, so it needs no secret.
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@EnableConfigurationProperties(GatewaySecretProperties.class)
public class GatewaySecretConfig {

    @Bean
    GatewaySecretFilter gatewaySecretFilter(GatewaySecretProperties properties, ObjectMapper objectMapper) {
        return new GatewaySecretFilter(properties.value(), objectMapper);
    }
}
