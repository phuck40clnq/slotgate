package com.example.auth.adapter.web;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import com.example.auth.adapter.web.dto.CreateStudentTicketRequest;
import com.example.auth.adapter.web.dto.StudentTicketResponse;
import com.example.auth.application.dto.command.IssueStudentTicketCommand;
import com.example.auth.application.port.in.IssueStudentTicketUseCase;

@RestController
@RequiredArgsConstructor
public class StudentTicketController {

    private final IssueStudentTicketUseCase issueStudentTicket;

    // A missing key reaches the use case as an empty one, which matches no key, so both answer API_KEY_INVALID.
    @PostMapping("/api/v1/auth/student-tickets")
    StudentTicketResponse create(
        @RequestHeader(name = "X-Api-Key", defaultValue = "") String apiKey,
        @Valid @RequestBody CreateStudentTicketRequest request
    ) {
        IssueStudentTicketCommand command = new IssueStudentTicketCommand(apiKey, request.studentId());
        return StudentTicketResponse.from(issueStudentTicket.issue(command));
    }
}
