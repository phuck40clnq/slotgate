package com.example.auth.application.dto.command;

import java.util.Objects;
import java.util.UUID;

public record IssueStudentTicketCommand(String apiKey, UUID studentId) {

    public IssueStudentTicketCommand {
        Objects.requireNonNull(apiKey, "apiKey");
        Objects.requireNonNull(studentId, "studentId");
    }

    // Leaves the key out, so that logging this command by mistake does not write the key to a log.
    @Override
    public String toString() {
        return "IssueStudentTicketCommand[studentId=" + studentId + "]";
    }
}
