package com.example.auth.adapter.system;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigInteger;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.RSAPublicKeySpec;
import java.util.Base64;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.example.auth.adapter.system.dto.JwksResponse;
import com.example.auth.infrastructure.security.jwt.jwks.KeyDescriptor;

class JwksMapperTest {

    private static final int MODULUS_BYTES = 256;
    // Like every 2048-bit modulus it has its top bit set, so BigInteger puts a zero sign byte before its 256 bytes.
    private static final BigInteger MODULUS = BigInteger.ONE.shiftLeft(2047).setBit(0);

    @Test
    void writesTheModulusWithoutALeadingZeroByte() throws GeneralSecurityException {
        KeyDescriptor key = new KeyDescriptor("test-key", "RS256", "sig", publicKey());

        JwksResponse response = JwksMapper.toResponse(List.of(key));

        byte[] modulus = Base64.getUrlDecoder().decode((String) response.keys().getFirst().get("n"));
        assertThat(modulus).hasSize(MODULUS_BYTES);
        assertThat(new BigInteger(1, modulus)).isEqualTo(MODULUS);
    }

    private static PublicKey publicKey() throws GeneralSecurityException {
        return KeyFactory.getInstance("RSA").generatePublic(new RSAPublicKeySpec(MODULUS, BigInteger.valueOf(65537)));
    }
}
