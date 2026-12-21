package com.example.seatinventory.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.web.client.RestTemplateCustomizer;
import org.springframework.context.annotation.Bean;

import com.example.seatinventory.common.filter.GatewaySecretFilter;
import com.example.seatinventory.config.GatewaySecretProperties;

/**
 * Lets {@code TestRestTemplate} call the service as the gateway does, with the shared secret on every request.
 */
@TestConfiguration
public class GatewayCaller {

    /** The secret of application-test.yml, for a test that does not call through {@code TestRestTemplate}. */
    static final String SECRET = "test-gateway-secret-of-32-characters";

    @Bean
    RestTemplateCustomizer addGatewaySecret(GatewaySecretProperties gatewaySecret) {
        return rest -> rest.getInterceptors().add((request, body, execution) -> {
            request.getHeaders().addIfAbsent(GatewaySecretFilter.HEADER, gatewaySecret.value());
            return execution.execute(request, body);
        });
    }
}
