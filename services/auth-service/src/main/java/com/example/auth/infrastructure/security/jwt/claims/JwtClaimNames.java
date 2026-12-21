package com.example.auth.infrastructure.security.jwt.claims;

public final class JwtClaimNames {
    
    private JwtClaimNames() {}

    // Json Web Token registered claims
    public static final String ISSUER = "iss";
    public static final String SUBJECT = "sub";
    public static final String ISSUED_AT = "iat";
    public static final String EXPIRES_AT = "exp";
    public static final String AUDIENCE = "aud";

    public static final String ID = "jti";

    // Claims of a student ticket (ADR-0012, ADR-0015)
    public static final String SCOPE = "scope";
    public static final String AUTHORIZED_PARTY = "azp";
    public static final String AUTHENTICATED_AT = "auth_time";
    public static final String TENANT = "tenant";

}
