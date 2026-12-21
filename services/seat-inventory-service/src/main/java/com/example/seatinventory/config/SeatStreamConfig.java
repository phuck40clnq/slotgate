package com.example.seatinventory.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.example.seatinventory.adapter.web.stream.SeatStreamLimits;

@Configuration
@EnableConfigurationProperties(SeatStreamProperties.class)
public class SeatStreamConfig {

    @Bean
    SeatStreamLimits seatStreamLimits(SeatStreamProperties properties) {
        return new SeatStreamLimits(properties.limit(), properties.keepAliveInterval(), properties.maxDuration());
    }
}
