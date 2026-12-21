package com.example.seatinventory.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.example.seatinventory.common.filter.GatewaySecretFilter;
import com.fasterxml.jackson.databind.ObjectMapper;

@Configuration
@EnableConfigurationProperties(GatewaySecretProperties.class)
public class GatewaySecretConfig {

    @Bean
    GatewaySecretFilter gatewaySecretFilter(GatewaySecretProperties properties, ObjectMapper objectMapper) {
        return new GatewaySecretFilter(properties.value(), objectMapper);
    }
}
