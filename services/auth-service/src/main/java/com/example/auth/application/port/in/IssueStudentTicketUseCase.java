package com.example.auth.application.port.in;

import com.example.auth.application.dto.command.IssueStudentTicketCommand;
import com.example.auth.application.dto.result.StudentTicketResult;
import com.example.auth.common.exception.BusinessException;

/**
 * Issues a new ticket for one student to the school's server that presents an active API key, and stores nothing.
 */
public interface IssueStudentTicketUseCase {

    /**
     * @throws BusinessException with {@code API_KEY_INVALID} when no key matches
     * @throws BusinessException with {@code API_KEY_REVOKED} when the key was revoked
     */
    StudentTicketResult issue(IssueStudentTicketCommand command);
}
