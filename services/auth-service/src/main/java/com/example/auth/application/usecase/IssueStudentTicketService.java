package com.example.auth.application.usecase;

import java.time.Clock;
import java.util.Map;

import org.springframework.stereotype.Service;

import com.example.auth.application.dto.command.IssueStudentTicketCommand;
import com.example.auth.application.dto.result.StudentTicketResult;
import com.example.auth.application.port.in.IssueStudentTicketUseCase;
import com.example.auth.application.port.out.ApiKeyRepositoryPort;
import com.example.auth.application.port.out.IdGeneratorPort;
import com.example.auth.application.port.out.StudentTicketSignerPort;
import com.example.auth.common.error.AuthBusinessErrorCode;
import com.example.auth.common.exception.BusinessException;
import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyState;
import com.example.auth.domain.model.StudentTicket;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class IssueStudentTicketService implements IssueStudentTicketUseCase {

    private final ApiKeyRepositoryPort apiKeys;
    private final IdGeneratorPort idGenerator;
    private final StudentTicketSignerPort signer;
    private final Clock clock;

    @Override
    public StudentTicketResult issue(IssueStudentTicketCommand command) {
        ApiKey apiKey = activeKeyOf(command.apiKey());
        StudentTicket ticket =
            new StudentTicket(idGenerator.nextId(), command.studentId(), apiKey, clock.instant());
        return new StudentTicketResult(signer.sign(ticket), ticket.expiresAt());
    }

    private ApiKey activeKeyOf(String presentedKey) {
        ApiKey apiKey = apiKeys.findByHash(ApiKey.hashOf(presentedKey))
            .orElseThrow(() -> new BusinessException(AuthBusinessErrorCode.API_KEY_INVALID));
        return switch (apiKey.getState()) {
            case ApiKeyState.Active active -> apiKey;
            case ApiKeyState.Revoked revoked -> throw new BusinessException(
                AuthBusinessErrorCode.API_KEY_REVOKED, Map.of("apiKeyId", apiKey.getId()));
        };
    }
}
