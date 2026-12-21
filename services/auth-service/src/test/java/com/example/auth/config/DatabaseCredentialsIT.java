package com.example.auth.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.MutablePropertySources;
import org.springframework.core.env.PropertyResolver;
import org.springframework.core.env.PropertySourcesPropertyResolver;
import org.springframework.core.io.ClassPathResource;

// Outside the local profile, the database and its credentials come from the environment only, so a
// variable left unset never falls back to a value written in the repository.
class DatabaseCredentialsIT {

    @Test
    void takesDatabaseAndCredentialsFromEnvironment() throws IOException {
        String url = "jdbc:postgresql://db.example.test:5432/auth_db";
        Map<String, Object> variables = Map.of("DB_URL", url, "DB_USER", "auth_user", "DB_PASS", "auth_pass");

        PropertyResolver settings = settingsWith(variables);

        assertThat(settings.getProperty("spring.datasource.url")).isEqualTo(url);
        assertThat(settings.getProperty("spring.datasource.username")).isEqualTo("auth_user");
        assertThat(settings.getProperty("spring.datasource.password")).isEqualTo("auth_pass");
    }

    @ParameterizedTest(name = "{0}, {1}")
    @CsvSource({
        "spring.datasource.url, DB_URL",
        "spring.datasource.username, DB_USER",
        "spring.datasource.password, DB_PASS"
    })
    void hasNoDefaultForUnsetVariable(String key, String variable) throws IOException {
        PropertyResolver settings = settingsWith(Map.of());

        assertThatThrownBy(() -> settings.getProperty(key))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("'" + variable + "'");
    }

    // Only application.yml and the given variables, never the variables of the machine running the test.
    private static PropertyResolver settingsWith(Map<String, Object> variables) throws IOException {
        MutablePropertySources sources = new MutablePropertySources();
        sources.addFirst(new MapPropertySource("variables", variables));
        new YamlPropertySourceLoader()
            .load("application", new ClassPathResource("application.yml"))
            .forEach(sources::addLast);
        return new PropertySourcesPropertyResolver(sources);
    }
}
