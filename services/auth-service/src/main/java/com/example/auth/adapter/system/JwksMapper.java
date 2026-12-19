package com.example.auth.adapter.system;

import java.math.BigInteger;
import java.security.interfaces.RSAPublicKey;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import com.example.auth.adapter.system.dto.JwksResponse;
import com.example.auth.infrastructure.security.jwt.jwks.KeyDescriptor;

public final class JwksMapper {
    
    private JwksMapper() {}

    public static JwksResponse toResponse(List<KeyDescriptor> keys) {
        return new JwksResponse(
            keys.stream()
                .map(JwksMapper::toJwk)
                .toList()
        );
    }

    private static Map<String, Object> toJwk(KeyDescriptor key) {
        RSAPublicKey rsa = (RSAPublicKey) key.publicKey();

        return Map.of(
            "kty", "RSA",
            "kid", key.keyId(),
            "use", key.usage(),     // "sig"
            "alg", key.algorithm(), // "RS256"
            "n", base64Url(rsa.getModulus()),
            "e", base64Url(rsa.getPublicExponent())
        );
    }

    // RFC 7518 section 6.3.1.1 allows no leading zero byte, which BigInteger adds as a sign when the top bit is set.
    private static String base64Url(BigInteger value) {
        byte[] bytes = value.toByteArray();
        int start = bytes[0] == 0 ? 1 : 0;
        return Base64.getUrlEncoder()
            .withoutPadding()
            .encodeToString(Arrays.copyOfRange(bytes, start, bytes.length));
    }

}
