package com.example.seatinventory.adapter.web.stream;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.locks.Condition;
import java.util.concurrent.locks.Lock;
import java.util.concurrent.locks.ReentrantLock;

import org.springframework.stereotype.Component;

/**
 * Shows the newest seat counts to every open stream of this instance. A slow stream has no queue of its own:
 * it skips to the newest counts, so it holds no memory and delays nobody.
 */
@Component
class SeatCountBoard {

    private final Lock lock = new ReentrantLock();
    private final Condition published = lock.newCondition();

    private SeatCounts newest = SeatCounts.NEVER_READ;
    private boolean isUpToDate;

    void publish(Map<UUID, Integer> seatsLeftBySection) {
        lock.lock();
        try {
            boolean isFirstRead = newest.version() == SeatCounts.NEVER_READ.version();
            boolean hasChanged = isFirstRead || !newest.seatsLeftBySection().equals(seatsLeftBySection);
            if (hasChanged) {
                newest = newest.next(seatsLeftBySection);
            }
            if (hasChanged || !isUpToDate) {
                published.signalAll();
            }
            isUpToDate = true;
        } finally {
            lock.unlock();
        }
    }

    /**
     * Hides the counts until the next publish, so that a new stream never starts with old numbers.
     */
    void withdraw() {
        lock.lock();
        try {
            isUpToDate = false;
        } finally {
            lock.unlock();
        }
    }

    /**
     * Waits for counts newer than the ones a stream sent, and returns those same ones when none come in time.
     */
    SeatCounts awaitNewerThan(SeatCounts sent, Duration timeout) throws InterruptedException {
        long nanosLeft = timeout.toNanos();
        lock.lockInterruptibly();
        try {
            while (!isUpToDate || newest.version() <= sent.version()) {
                if (nanosLeft <= 0) {
                    return sent;
                }
                nanosLeft = published.awaitNanos(nanosLeft);
            }
            return newest;
        } finally {
            lock.unlock();
        }
    }
}
