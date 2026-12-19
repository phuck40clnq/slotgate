package com.example.auth.application.usecase;

import java.time.Clock;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.auth.application.dto.command.RevokeApiKeyCommand;
import com.example.auth.application.dto.result.RevokeApiKeyResult;
import com.example.auth.application.port.in.RevokeApiKeyUseCase;
import com.example.auth.application.port.out.ApiKeyRepositoryPort;
import com.example.auth.common.error.AuthBusinessErrorCode;
import com.example.auth.common.exception.BusinessException;
import com.example.auth.domain.model.ApiKey;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class RevokeApiKeyService implements RevokeApiKeyUseCase {

    private final ApiKeyRepositoryPort apiKeys;
    private final Clock clock;

    @Override
    @Transactional
    public RevokeApiKeyResult revoke(RevokeApiKeyCommand command) {
        ApiKey revoked = apiKeys.findByIdForUpdate(command.id())
            .orElseThrow(() -> new BusinessException(
                AuthBusinessErrorCode.API_KEY_NOT_FOUND, Map.of("id", command.id())))
            .revoke(clock.instant());
        apiKeys.save(revoked);
        return RevokeApiKeyResult.from(revoked);
    }
}
