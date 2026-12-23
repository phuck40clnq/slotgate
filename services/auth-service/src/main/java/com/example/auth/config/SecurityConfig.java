package com.example.auth.config;

import java.io.IOException;

import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

import com.example.auth.common.error.ErrorResponse;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.servlet.http.HttpServletResponse;

/**
 * Opens only the operations that callers outside the service use, and denies every other path. Registration and
 * sign-in by password open in the {@code local} profile only.
 */
@Configuration
// An API key command starts no web server, so it has no request to secure and no HttpSecurity to build one.
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
        HttpSecurity http, ObjectMapper objectMapper, Environment environment
    ) throws Exception {
        // Anyone could register on a public address, so passwords stay a tool of local development.
        AuthorizationDecision passwordSignIn = new AuthorizationDecision(environment.matchesProfiles("local"));
        http
            // Callers send credentials in the request, never in a cookie, so no forged request can carry them.
            .csrf(csrf -> csrf.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            // The default logout filter answers POST /logout before the rules below apply.
            .logout(logout -> logout.disable())
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.POST, "/api/v1/auth/register", "/api/v1/auth/login")
                .access((authentication, context) -> passwordSignIn)
                // The use case checks the API key itself, as it does a password (ADR-0012).
                .requestMatchers(HttpMethod.POST, "/api/v1/auth/student-tickets").permitAll()
                .requestMatchers(HttpMethod.GET, "/oauth2/jwks", "/actuator/health").permitAll()
                // An uptime monitor checks health with HEAD, which gets the headers of a GET without its body.
                .requestMatchers(HttpMethod.HEAD, "/actuator/health").permitAll()
                .anyRequest().denyAll()
            )
            // A denied path answers as if no operation served it, so it reveals nothing that exists there.
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint((request, response, exception) -> writeNotFound(response, objectMapper))
                .accessDeniedHandler((request, response, exception) -> writeNotFound(response, objectMapper))
            );
        return http.build();
    }

    private static void writeNotFound(HttpServletResponse response, ObjectMapper objectMapper) throws IOException {
        response.setStatus(HttpStatus.NOT_FOUND.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getOutputStream(), ErrorResponse.resourceNotFound());
    }
}
