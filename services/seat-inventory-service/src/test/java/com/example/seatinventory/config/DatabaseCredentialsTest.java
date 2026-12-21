package com.example.seatinventory.config;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.MutablePropertySources;
import org.springframework.core.env.PropertyResolver;
import org.springframework.core.env.PropertySourcesPropertyResolver;
import org.springframework.core.io.ClassPathResource;

class DatabaseCredentialsTest {

    // Outside the local profile a variable left unset stops the service, instead of a value written in the repository.
    @ParameterizedTest(name = "{0}, {1}")
    @CsvSource({
        "spring.datasource.url, DB_URL",
        "spring.datasource.username, DB_USER",
        "spring.datasource.password, DB_PASS"
    })
    void hasNoDefaultForUnsetVariable(String key, String variable) throws IOException {
        MutablePropertySources sources = new MutablePropertySources();
        new YamlPropertySourceLoader()
            .load("application", new ClassPathResource("application.yml"))
            .forEach(sources::addLast);
        PropertyResolver settings = new PropertySourcesPropertyResolver(sources);

        assertThatThrownBy(() -> settings.getProperty(key))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("'" + variable + "'");
    }
}
