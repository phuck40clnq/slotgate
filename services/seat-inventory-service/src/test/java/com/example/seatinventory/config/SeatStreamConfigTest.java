package com.example.seatinventory.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.validation.ValidationAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import com.example.seatinventory.adapter.web.stream.SeatStreamLimits;

class SeatStreamConfigTest {

    // The longest silence and the longest stream that the contract allows.
    private final ApplicationContextRunner service = new ApplicationContextRunner()
        .withConfiguration(AutoConfigurations.of(ValidationAutoConfiguration.class))
        .withUserConfiguration(SeatStreamConfig.class)
        .withPropertyValues(
            "seat-stream.limit=1000", "seat-stream.keep-alive-interval=PT15S", "seat-stream.max-duration=PT5M");

    @Test
    void startsAtTheEdgeOfWhatTheContractPromises() {
        service.run(context -> assertThat(context).hasSingleBean(SeatStreamLimits.class));
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "seat-stream.keep-alive-interval=PT15.001S",
        "seat-stream.keep-alive-interval=10",
        "seat-stream.max-duration=PT5M0.001S",
        "seat-stream.max-duration=300",
        "seat-stream.limit=-1"
    })
    void refusesToStartWithASettingOutOfBounds(String setting) {
        service.withPropertyValues(setting).run(context -> assertThat(context).hasFailed());
    }
}
