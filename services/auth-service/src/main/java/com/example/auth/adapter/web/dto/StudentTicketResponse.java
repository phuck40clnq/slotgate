package com.example.auth.adapter.web.dto;

import java.time.Instant;
import java.util.Objects;

import com.example.auth.application.dto.result.StudentTicketResult;

public record StudentTicketResponse(String ticket, Instant expiresAt) {

    public StudentTicketResponse {
        Objects.requireNonNull(ticket, "ticket");
        Objects.requireNonNull(expiresAt, "expiresAt");
    }

    public static StudentTicketResponse from(StudentTicketResult result) {
        return new StudentTicketResponse(result.ticket(), result.expiresAt());
    }
}
