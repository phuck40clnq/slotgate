package com.example.auth.support;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * Releases many callers at the same moment and collects what each of them got. Any failure fails the run.
 */
public final class ParallelCallers {

    private ParallelCallers() {
    }

    public static <T> List<T> run(int callers, Callable<T> call) {
        CountDownLatch startLine = new CountDownLatch(callers);
        Callable<T> callAtTheSameMoment = () -> {
            startLine.countDown();
            startLine.await();
            return call.call();
        };
        try (ExecutorService executor = Executors.newFixedThreadPool(callers)) {
            List<T> results = new ArrayList<>();
            for (Future<T> result : executor.invokeAll(Collections.nCopies(callers, callAtTheSameMoment))) {
                results.add(result.get());
            }
            return results;
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for callers", exception);
        } catch (ExecutionException exception) {
            throw new IllegalStateException("A caller failed unexpectedly", exception.getCause());
        }
    }
}
