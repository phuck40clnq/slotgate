package com.example.auth;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;

import com.example.auth.adapter.system.ApiKeyCommands;

// Users sign in through the login use case, so no default user with a generated password may exist.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class AuthServiceApplication {

    public static void main(String[] args) {
        SpringApplication application = new SpringApplication(AuthServiceApplication.class);
        if (ApiKeyCommands.isCommand(args)) {
            // A command opens no port, so it runs beside a running service, and its exit code tells the outcome.
            application.setWebApplicationType(WebApplicationType.NONE);
            System.exit(SpringApplication.exit(application.run(args)));
            return;
        }
        application.run(args);
    }
}
