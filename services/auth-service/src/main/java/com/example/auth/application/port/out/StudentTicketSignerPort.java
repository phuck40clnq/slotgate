package com.example.auth.application.port.out;

import com.example.auth.domain.model.StudentTicket;

/**
 * Writes a student ticket as the signed text that the gateway verifies.
 */
public interface StudentTicketSignerPort {

    String sign(StudentTicket ticket);
}
