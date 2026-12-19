package com.example.auth.support;

import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Consumer;

import com.example.auth.application.port.out.AuthUserRepositoryPort;
import com.example.auth.common.error.AuthInfrasErrorCode;
import com.example.auth.common.exception.InfrastructureException;
import com.example.auth.domain.model.AuthUser;

// Keeps users by email in memory, and can fail every save the way the database adapter does.
public final class InMemoryAuthUsers implements AuthUserRepositoryPort {

    private final Map<String, AuthUser> usersByEmail = new HashMap<>();
    private Consumer<AuthUser> saving = this::keep;

    public static InMemoryAuthUsers holding(AuthUser... users) {
        InMemoryAuthUsers repository = new InMemoryAuthUsers();
        for (AuthUser user : users) {
            repository.keep(user);
        }
        return repository;
    }

    public void failSavesWith(AuthInfrasErrorCode errorCode) {
        Objects.requireNonNull(errorCode, "errorCode");
        this.saving = user -> {
            throw new InfrastructureException(errorCode);
        };
    }

    @Override
    public void save(AuthUser user) {
        saving.accept(user);
    }

    @Override
    public Optional<AuthUser> findByEmail(String email) {
        return Optional.ofNullable(usersByEmail.get(email));
    }

    private void keep(AuthUser user) {
        usersByEmail.put(user.getEmail(), user);
    }
}
