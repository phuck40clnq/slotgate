package com.example.gateway.filter.requestid;

import java.util.UUID;

import org.springframework.core.Ordered;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;

import com.example.gateway.common.constants.HeaderConstants;
import com.example.gateway.common.order.FilterOrder;

import reactor.core.publisher.Mono;

/**
 * Gives every request one request ID: the {@code X-Request-Id} the client sent, or a new UUID (SVC-08).
 * The service behind the gateway receives it (SVC-10), the client gets it back in {@code X-Request-Id},
 * and every error the gateway answers names it as {@code traceId} (API-21).
 */
@Component
public class RequestIdFilter implements WebFilter, Ordered {

    private static final String ATTRIBUTE = RequestIdFilter.class.getName() + ".requestId";

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        String requestId = requestIdOf(exchange);
        exchange.getResponse().getHeaders().set(HeaderConstants.X_REQUEST_ID, requestId);
        ServerWebExchange forwarded = exchange.mutate()
            .request(request -> request.header(HeaderConstants.X_REQUEST_ID, requestId))
            .build();
        return chain.filter(forwarded);
    }

    @Override
    public int getOrder() {
        return FilterOrder.REQUEST_ID.value();
    }

    /**
     * Returns the request ID of an exchange. The first call fixes it, so the filter and the error handlers
     * see the same value; a mutated exchange shares the attributes of the one it came from.
     */
    public static String requestIdOf(ServerWebExchange exchange) {
        return (String) exchange.getAttributes().computeIfAbsent(ATTRIBUTE, name -> fromClientOrNew(exchange));
    }

    private static String fromClientOrNew(ServerWebExchange exchange) {
        String sent = exchange.getRequest().getHeaders().getFirst(HeaderConstants.X_REQUEST_ID);
        return StringUtils.hasText(sent) ? sent : UUID.randomUUID().toString();
    }
}
