package com.example.seatinventory.common.error;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;
import java.util.List;
import java.util.Objects;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Throws each failure from a controller behind Spring MVC, so the test sees which handler Spring picks for it.
 */
class GlobalExceptionHandlerTest {

    @Test
    void answersARollbackThatFailedAfterTheConnectionWasLostAsUnavailable() {
        MockMvcTester mvc = failingWith(rollbackFailedAfter(statementOnLostConnection()));

        MvcTestResult result = mvc.get().uri("/failure").exchange();

        assertThat(result)
            .hasStatus(HttpStatus.SERVICE_UNAVAILABLE)
            .bodyJson().extractingPath("$.code").isEqualTo("SERVICE_UNAVAILABLE");
    }

    @ParameterizedTest(name = "SQLState {0}")
    @ValueSource(strings = {"08000", "08003", "08006", "57P01", "57P02", "57P03"})
    void answersACommitThatFailedOnALostConnectionAsUnavailable(String sqlState) {
        MockMvcTester mvc = failingWith(commitFailedWith(new SQLException("Connection lost", sqlState)));

        MvcTestResult result = mvc.get().uri("/failure").exchange();

        assertThat(result)
            .hasStatus(HttpStatus.SERVICE_UNAVAILABLE)
            .bodyJson().extractingPath("$.code").isEqualTo("SERVICE_UNAVAILABLE");
    }

    @ParameterizedTest(name = "SQLState {0}")
    @NullSource
    @ValueSource(strings = {"23505", "40001", "57014"})
    void answersATransactionFailureWithoutALostConnectionAsAnInternalError(String sqlState) {
        MockMvcTester mvc = failingWith(commitFailedWith(new SQLException("Commit refused", sqlState)));

        MvcTestResult result = mvc.get().uri("/failure").exchange();

        assertThat(result)
            .hasStatus(HttpStatus.INTERNAL_SERVER_ERROR)
            .bodyJson().extractingPath("$.code").isEqualTo("INTERNAL_ERROR");
    }

    private static MockMvcTester failingWith(RuntimeException failure) {
        return MockMvcTester.of(
            List.of(new FailingController(failure)),
            builder -> builder.setControllerAdvice(new GlobalExceptionHandler()).build());
    }

    // As in the incident of 2026-12-18: PostgreSQL ends the connection with SQLState 57P01 under a statement.
    private static DataAccessResourceFailureException statementOnLostConnection() {
        return new DataAccessResourceFailureException(
            "PreparedStatementCallback",
            new SQLException("FATAL: terminating connection due to administrator command", "57P01"));
    }

    // The rollback then fails on the closed connection, whose exception from HikariCP carries no SQLState.
    private static TransactionSystemException rollbackFailedAfter(RuntimeException statementFailure) {
        TransactionSystemException rollbackFailure =
            new TransactionSystemException("JDBC rollback failed", new SQLException("Connection is closed"));
        rollbackFailure.initApplicationException(statementFailure);
        return rollbackFailure;
    }

    private static TransactionSystemException commitFailedWith(SQLException cause) {
        return new TransactionSystemException("Could not commit JDBC transaction", cause);
    }

    @RestController
    record FailingController(RuntimeException failure) {

        FailingController {
            Objects.requireNonNull(failure, "failure");
        }

        @GetMapping("/failure")
        void fail() {
            throw failure;
        }
    }
}
