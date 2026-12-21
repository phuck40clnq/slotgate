package com.example.seatinventory.adapter.web.dto;

import java.util.List;
import java.util.UUID;

public record SeatCountsEvent(List<SeatCount> sections) {

    public record SeatCount(UUID sectionId, int seatsLeft) {
    }
}
