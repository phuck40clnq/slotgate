package com.example.gateway.config;

import org.springframework.cloud.client.ServiceInstance;
import org.springframework.cloud.client.discovery.simple.SimpleDiscoveryProperties;
import org.springframework.context.annotation.Configuration;

/**
 * Stops the gateway at start-up when it would call a service over an unencrypted connection. Every request it forwards
 * carries the secret of the gateway and names the student (ADR-0021), so it uses {@code https}, except towards the
 * machine it runs on.
 */
@Configuration
public class ServiceAddressConfig {

    ServiceAddressConfig(SimpleDiscoveryProperties discovery) {
        discovery.getInstances().forEach((service, instances) ->
            instances.forEach(instance -> requireEncryption(service, instance)));
    }

    // The host and the scheme are read apart: getUri() rebuilds the address and writes a missing host as "null".
    private static void requireEncryption(String service, ServiceInstance instance) {
        String host = instance.getHost();
        if (host == null || !(instance.isSecure() || "localhost".equals(host))) {
            throw new IllegalArgumentException(
                "The address of " + service + " must be https://host[:port], or http://localhost[:port]");
        }
    }
}
