package com.example.seatinventory.common.error;

import java.sql.SQLException;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Stream;

import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import com.example.seatinventory.common.exception.BusinessException;

import lombok.extern.slf4j.Slf4j;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    // SQLState class 08 is a lost or refused connection; 57P01 to 57P03 mean PostgreSQL is shutting down,
    // has crashed, or does not take connections yet.
    private static final String CONNECTION_EXCEPTION_CLASS = "08";
    private static final Set<String> SERVER_GONE_STATES = Set.of("57P01", "57P02", "57P03");

    @ExceptionHandler(BusinessException.class)
    ResponseEntity<ErrorResponse> handleBusiness(BusinessException exception) {
        log.warn("Business rule rejected the request: code={}, params={}",
            exception.getErrorCode(), exception.getParams());
        return ResponseEntity
            .status(exception.getErrorCode().getStatus())
            .body(ErrorResponse.from(exception.getErrorCode()));
    }

    @ExceptionHandler({
        MethodArgumentNotValidException.class,
        MethodArgumentTypeMismatchException.class,
        MissingRequestHeaderException.class,
        HttpMessageNotReadableException.class
    })
    ResponseEntity<ErrorResponse> handleInvalidRequest(Exception exception) {
        log.warn("Invalid request: {}", exception.getMessage());
        return ResponseEntity.badRequest().body(ErrorResponse.invalidRequest());
    }

    @ExceptionHandler({
        DataAccessResourceFailureException.class,
        CannotCreateTransactionException.class
    })
    ResponseEntity<ErrorResponse> handleDatabaseUnavailable(Exception exception) {
        log.error("Dependency unavailable: DATABASE_UNAVAILABLE", exception);
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(ErrorResponse.serviceUnavailable());
    }

    @ExceptionHandler(TransactionSystemException.class)
    ResponseEntity<ErrorResponse> handleTransactionFailure(TransactionSystemException exception) {
        if (lostDatabaseConnection(exception)) {
            return handleDatabaseUnavailable(exception);
        }
        return handleUnexpected(exception);
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ErrorResponse> handleUnexpected(Exception exception) {
        log.error("Unexpected failure", exception);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ErrorResponse.internal());
    }

    // When a rollback fails, Spring keeps the statement's own error as the application exception, which is null
    // when no statement failed, as when only the commit does.
    private static boolean lostDatabaseConnection(TransactionSystemException exception) {
        return Stream.of(exception.getApplicationException(), exception)
            .flatMap(failure -> Stream.iterate(failure, Objects::nonNull, Throwable::getCause))
            .anyMatch(GlobalExceptionHandler::isConnectionLoss);
    }

    private static boolean isConnectionLoss(Throwable cause) {
        if (!(cause instanceof SQLException sqlException) || sqlException.getSQLState() == null) {
            return false;
        }
        String sqlState = sqlException.getSQLState();
        return sqlState.startsWith(CONNECTION_EXCEPTION_CLASS) || SERVER_GONE_STATES.contains(sqlState);
    }
}
