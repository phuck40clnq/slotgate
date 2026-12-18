package com.example.auth.application.port.in;

import com.example.auth.application.dto.command.CreateApiKeyCommand;
import com.example.auth.application.dto.result.CreateApiKeyResult;

/**
 * Creates an active API key for a school's server, stores only its hash and first characters, and returns the whole
 * key this once.
 */
public interface CreateApiKeyUseCase {

    CreateApiKeyResult create(CreateApiKeyCommand command);
}
