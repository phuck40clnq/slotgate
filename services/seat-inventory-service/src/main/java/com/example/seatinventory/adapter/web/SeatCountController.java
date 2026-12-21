package com.example.seatinventory.adapter.web;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyEmitter;

import com.example.seatinventory.adapter.web.stream.SeatCountStreams;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/seat-inventory/seat-counts")
@RequiredArgsConstructor
public class SeatCountController {

    private final SeatCountStreams seatCountStreams;

    @GetMapping
    public ResponseEntity<ResponseBodyEmitter> streamSeatCounts() {
        return ResponseEntity.ok().contentType(MediaType.TEXT_EVENT_STREAM).body(seatCountStreams.open());
    }
}
