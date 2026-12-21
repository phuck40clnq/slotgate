package com.example.auth.application.usecase;

import java.time.Clock;

import org.springframework.stereotype.Service;

import com.example.auth.application.dto.command.CreateApiKeyCommand;
import com.example.auth.application.dto.result.CreateApiKeyResult;
import com.example.auth.application.port.in.CreateApiKeyUseCase;
import com.example.auth.application.port.out.ApiKeyRepositoryPort;
import com.example.auth.application.port.out.ApiKeySecretGeneratorPort;
import com.example.auth.application.port.out.IdGeneratorPort;
import com.example.auth.domain.model.ApiKey;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class CreateApiKeyService implements CreateApiKeyUseCase {

    private final ApiKeyRepositoryPort apiKeys;
    private final IdGeneratorPort idGenerator;
    private final ApiKeySecretGeneratorPort secretGenerator;
    private final Clock clock;

    @Override
    public CreateApiKeyResult create(CreateApiKeyCommand command) {
        String key = command.grant().environment().keyStart() + secretGenerator.nextSecret();
        ApiKey apiKey = ApiKey.issue(idGenerator.nextId(), command.grant(), key, clock.instant());
        apiKeys.save(apiKey);
        return CreateApiKeyResult.of(apiKey, key);
    }
}
