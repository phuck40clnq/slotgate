package com.example.seatinventory.adapter.web.stream;

import java.util.Map;
import java.util.UUID;

import com.example.seatinventory.adapter.web.dto.SeatCountsEvent;
import com.example.seatinventory.adapter.web.dto.SeatCountsEvent.SeatCount;

/**
 * The seats left of every section at one read. A read that finds other numbers gets the next version.
 */
record SeatCounts(long version, Map<UUID, Integer> seatsLeftBySection) {

    static final SeatCounts NEVER_READ = new SeatCounts(0, Map.of());

    SeatCounts {
        seatsLeftBySection = Map.copyOf(seatsLeftBySection);
    }

    SeatCounts next(Map<UUID, Integer> newSeatsLeftBySection) {
        return new SeatCounts(version + 1, newSeatsLeftBySection);
    }

    SeatCountsEvent changesSince(SeatCounts earlier) {
        return new SeatCountsEvent(seatsLeftBySection.entrySet().stream()
            .filter(count -> !count.getValue().equals(earlier.seatsLeftBySection().get(count.getKey())))
            .map(count -> new SeatCount(count.getKey(), count.getValue()))
            .toList());
    }
}
