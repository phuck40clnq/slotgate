package com.example.auth.infrastructure.security.jwt;

import java.util.Map;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import com.example.auth.application.port.out.StudentTicketSignerPort;
import com.example.auth.domain.model.StudentTicket;
import com.example.auth.infrastructure.security.jwt.claims.JwtClaimNames;

/**
 * Signs a student ticket as a JWT with the claims that the auth contract lists.
 */
@Component
@RequiredArgsConstructor
public class JwtStudentTicketSigner implements StudentTicketSignerPort {

    private static final String STUDENT_SCOPE = "student";

    private final JwtProperties properties;
    private final JwtSigner signer;

    @Override
    public String sign(StudentTicket ticket) {
        long issuedAt = ticket.issuedAt().getEpochSecond();
        return signer.sign(Map.of(
            JwtClaimNames.ISSUER, properties.issuer(),
            JwtClaimNames.SUBJECT, ticket.studentId().toString(),
            JwtClaimNames.AUDIENCE, properties.audiences(),
            JwtClaimNames.SCOPE, STUDENT_SCOPE,
            JwtClaimNames.AUTHORIZED_PARTY, ticket.apiKey().getId().toString(),
            JwtClaimNames.TENANT, ticket.apiKey().getGrant().tenantId().toString(),
            JwtClaimNames.AUTHENTICATED_AT, issuedAt,
            JwtClaimNames.ISSUED_AT, issuedAt,
            JwtClaimNames.EXPIRES_AT, ticket.expiresAt().getEpochSecond(),
            JwtClaimNames.ID, ticket.id().toString()));
    }
}
