package com.example.gateway.common.order;

import org.springframework.core.Ordered;
import org.springframework.security.config.web.server.SecurityWebFiltersOrder;

/**
 * {@code FilterOrder} defines execution ordering
 * for gateway filters.
 * 
 * <p>
 * Orders that depend on security state
 * {@link org.springframework.security.config.web.server.SecurityWebFiltersOrder}
 * to ensure correct execution relative to
 * Spring Security's filter chain.
 * </p>
 * 
 * <p>
 * Rules:
 * <ul>
 *   <li>Infrastructure filters (trace, metrics) execute early</li>
 *   <li>Security-dependent filters execute after authentication</li>
 *   <li>Post-processing filters (e.g. logging) execute last</li>
 * </ul>
 * </p>
 */
public enum FilterOrder {

    /**
     * Gives every request its request ID before Spring Security runs,
     * so the errors that security writes carry it too.
     */
    REQUEST_ID(Ordered.HIGHEST_PRECEDENCE),

    /**
     * Progagates authenticated identity information
     * after Spring Security authentication has completed.
     */
    IDENTITY_PROPAGATION(
        SecurityWebFiltersOrder.AUTHENTICATION.getOrder() + 10
    ),

    /**
     * Adds the secret of the gateway once the caller is known,
     * so a request that is refused never carries it.
     */
    GATEWAY_SECRET(
        SecurityWebFiltersOrder.AUTHENTICATION.getOrder() + 20
    );

    private final int value;

    FilterOrder(int value) {
        this.value = value;
    }

    /**
     * Returns the filter execution order.
     * 
     * @return filter order value
     */
    public int value() { return this.value; }

}
