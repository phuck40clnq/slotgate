package com.example.gateway;

import static org.assertj.core.api.Assertions.assertThat;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.core.env.Environment;

// A host such as Render runs the gateway without the local profile and chooses its port through PORT.
// MOCK keeps server.port as configured, where RANDOM_PORT would replace it with 0.
@SpringBootTest(
    webEnvironment = WebEnvironment.MOCK,
    properties = {
        "OAUTH_JWK_SET_URI=http://localhost/unused-jwks",
        "PORT=" + ServerPortIT.HOST_PORT
    }
)
@RequiredArgsConstructor
class ServerPortIT {

    static final int HOST_PORT = 18080;

    private final Environment environment;

    @Test
    void takesServerPortFromPortVariableOutsideLocalProfile() {
        Integer port = environment.getProperty("server.port", Integer.class);

        assertThat(port).isEqualTo(HOST_PORT);
    }
}
