package com.example.seatinventory.support;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import com.example.seatinventory.adapter.web.dto.SeatCountsEvent;
import com.example.seatinventory.common.filter.GatewaySecretFilter;

/**
 * Opens one seat count stream as a page does, and keeps what it reads until it is closed.
 */
public final class SeatCountReading implements AutoCloseable {

    private static final String PATH = "/api/v1/seat-inventory/seat-counts";
    private static final int SMALL_BUFFER_BYTES = 4096;
    private static final ObjectMapper JSON = new ObjectMapper();

    private final InputStream stream;
    private final List<SeatCountsEvent> events = new CopyOnWriteArrayList<>();
    private final List<String> comments = new CopyOnWriteArrayList<>();
    private final Map<UUID, Integer> seatsLeft = new ConcurrentHashMap<>();
    private volatile End end = End.NOT_YET;

    /** How a stream ended for the page that reads it. */
    public enum End { NOT_YET, COMPLETE, BROKEN_OFF }

    private SeatCountReading(InputStream stream) {
        this.stream = Objects.requireNonNull(stream, "stream");
    }

    /** Opens a stream of the service at this address and reads it from the start. */
    public static SeatCountReading start(String serviceUrl) {
        HttpRequest request = HttpRequest.newBuilder(URI.create(serviceUrl + PATH))
            .header("Accept", "text/event-stream")
            .header(GatewaySecretFilter.HEADER, GatewayCaller.SECRET)
            .build();
        try {
            // A client of its own gives every stream its own connection, as every page has.
            SeatCountReading page = new SeatCountReading(
                HttpClient.newHttpClient().send(request, BodyHandlers.ofInputStream()).body());
            page.read();
            return page;
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Stream was not opened", exception);
        }
    }

    /** Opens a stream and reads nothing until {@link #read()}, so the service soon cannot write any further. */
    public static SeatCountReading startWithoutReading(String serviceUrl) {
        try {
            URI service = URI.create(serviceUrl);
            Socket socket = new Socket();
            socket.setReceiveBufferSize(SMALL_BUFFER_BYTES);
            socket.connect(new InetSocketAddress(service.getHost(), service.getPort()));
            // HTTP/1.0 has no chunks, so the bytes of the connection are the lines of the stream.
            String request = "GET " + PATH + " HTTP/1.0\r\n"
                + GatewaySecretFilter.HEADER + ": " + GatewayCaller.SECRET + "\r\n\r\n";
            socket.getOutputStream().write(request.getBytes(StandardCharsets.US_ASCII));
            return new SeatCountReading(socket.getInputStream());
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    public void read() {
        Thread.ofPlatform().daemon().start(this::readLines);
    }

    public List<SeatCountsEvent> events() {
        return List.copyOf(events);
    }

    public List<String> comments() {
        return List.copyOf(comments);
    }

    public boolean shows(UUID sectionId, int seats) {
        return Integer.valueOf(seats).equals(seatsLeft.get(sectionId));
    }

    public End end() {
        return end;
    }

    @Override
    public void close() {
        try {
            stream.close();
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    private void readLines() {
        try {
            new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8)).lines().forEach(this::keep);
            end = End.COMPLETE;
        } catch (UncheckedIOException exception) {
            end = End.BROKEN_OFF;
        }
    }

    private void keep(String line) {
        if (line.startsWith("data: ")) {
            SeatCountsEvent event = parse(line.substring("data: ".length()));
            // The event comes first, so a test that waits for a number then finds the event that brought it.
            events.add(event);
            event.sections().forEach(count -> seatsLeft.put(count.sectionId(), count.seatsLeft()));
        } else if (line.startsWith(":")) {
            comments.add(line);
        }
    }

    private static SeatCountsEvent parse(String json) {
        try {
            return JSON.readValue(json, SeatCountsEvent.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Event is not the JSON of the contract: " + json, exception);
        }
    }
}
