package com.example.gateway.filter.gatewaysecret;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.web.server.ServerWebExchange;

import com.example.gateway.common.constants.HeaderConstants;
import com.example.gateway.common.order.FilterOrder;

import reactor.core.publisher.Mono;

/**
 * Adds the secret that proves to a service that a request came through the gateway (ADR-0021). It replaces any
 * value the client sent, and only the forwarded request carries it, never the response.
 */
public class GatewaySecretFilter implements GlobalFilter, Ordered {

    private static final int MIN_LENGTH = 32;

    private final String secret;

    public GatewaySecretFilter(String secret) {
        if (secret.length() < MIN_LENGTH) {
            throw new IllegalArgumentException("GATEWAY_SECRET must have at least " + MIN_LENGTH + " characters");
        }
        this.secret = secret;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerWebExchange forwarded = exchange.mutate()
            .request(request -> request.header(HeaderConstants.X_INTERNAL_GATEWAY_SECRET, secret))
            .build();
        return chain.filter(forwarded);
    }

    @Override
    public int getOrder() {
        return FilterOrder.GATEWAY_SECRET.value();
    }
}
