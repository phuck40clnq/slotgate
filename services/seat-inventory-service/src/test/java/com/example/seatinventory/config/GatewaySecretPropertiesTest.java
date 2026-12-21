package com.example.seatinventory.config;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;

import org.junit.jupiter.api.Test;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.MutablePropertySources;
import org.springframework.core.env.PropertyResolver;
import org.springframework.core.env.PropertySourcesPropertyResolver;
import org.springframework.core.io.ClassPathResource;

class GatewaySecretPropertiesTest {

    // A default outside the local profile would be public, and a deployment that forgot the secret would start with it.
    @Test
    void hasNoDefaultOutsideTheLocalProfile() throws IOException {
        MutablePropertySources sources = new MutablePropertySources();
        new YamlPropertySourceLoader()
            .load("application", new ClassPathResource("application.yml"))
            .forEach(sources::addLast);
        PropertyResolver settings = new PropertySourcesPropertyResolver(sources);

        assertThatThrownBy(() -> settings.getProperty("gateway-secret.value"))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("'GATEWAY_SECRET'");
    }
}
