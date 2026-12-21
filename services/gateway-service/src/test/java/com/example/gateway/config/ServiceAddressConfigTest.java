package com.example.gateway.config;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.cloud.client.DefaultServiceInstance;
import org.springframework.cloud.client.discovery.simple.SimpleDiscoveryProperties;

class ServiceAddressConfigTest {

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"https://auth.example.test", "https://auth.example.test:8443", "http://localhost:8082"})
    void acceptsEncryptedAndLocalAddresses(String address) {
        SimpleDiscoveryProperties discovery = authServiceAt(address);

        assertThatCode(() -> new ServiceAddressConfig(discovery)).doesNotThrowAnyException();
    }

    @ParameterizedTest(name = "\"{0}\"")
    @ValueSource(strings = {
        "http://auth.example.test", "http://localhost.example.test", "https:auth.example.test", "auth.example.test", ""
    })
    void refusesAnyOtherAddress(String address) {
        SimpleDiscoveryProperties discovery = authServiceAt(address);

        assertThatThrownBy(() -> new ServiceAddressConfig(discovery))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("auth-service");
    }

    private static SimpleDiscoveryProperties authServiceAt(String address) {
        DefaultServiceInstance instance = new DefaultServiceInstance();
        instance.setUri(URI.create(address));
        SimpleDiscoveryProperties discovery = new SimpleDiscoveryProperties();
        discovery.setInstances(Map.of("auth-service", List.of(instance)));
        return discovery;
    }
}
