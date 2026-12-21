package com.example.auth.adapter.web.dto;

import java.util.UUID;

import jakarta.validation.constraints.NotNull;

public record CreateStudentTicketRequest(@NotNull UUID studentId) {
}
