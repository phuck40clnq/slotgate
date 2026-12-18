package com.example.auth.application.port.in;

import com.example.auth.application.dto.command.RevokeApiKeyCommand;
import com.example.auth.application.dto.result.RevokeApiKeyResult;

/**
 * Revokes an API key for good; revoking it again keeps the time it was first revoked.
 */
public interface RevokeApiKeyUseCase {

    /**
     * @throws com.example.auth.common.exception.BusinessException API_KEY_NOT_FOUND
     */
    RevokeApiKeyResult revoke(RevokeApiKeyCommand command);
}
