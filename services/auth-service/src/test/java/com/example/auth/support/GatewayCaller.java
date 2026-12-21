package com.example.auth.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.web.client.RestTemplateCustomizer;
import org.springframework.context.annotation.Bean;

import com.example.auth.common.filter.GatewaySecretFilter;
import com.example.auth.config.GatewaySecretProperties;

/**
 * Lets {@code TestRestTemplate} call the service as the gateway does, with the shared secret on every request.
 */
@TestConfiguration
public class GatewayCaller {

    @Bean
    RestTemplateCustomizer addGatewaySecret(GatewaySecretProperties gatewaySecret) {
        return rest -> rest.getInterceptors().add((request, body, execution) -> {
            request.getHeaders().addIfAbsent(GatewaySecretFilter.HEADER, gatewaySecret.value());
            return execution.execute(request, body);
        });
    }
}
