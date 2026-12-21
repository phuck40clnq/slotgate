package com.example.gateway.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.example.gateway.filter.gatewaysecret.GatewaySecretFilter;

@Configuration
@EnableConfigurationProperties(GatewaySecretProperties.class)
public class GatewaySecretConfig {

    @Bean
    GatewaySecretFilter gatewaySecretFilter(GatewaySecretProperties properties) {
        return new GatewaySecretFilter(properties.value());
    }
}
