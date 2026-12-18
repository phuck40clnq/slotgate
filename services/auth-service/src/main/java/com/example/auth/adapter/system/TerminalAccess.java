package com.example.auth.adapter.system;

import java.io.PrintWriter;
import java.util.Objects;

/**
 * Whether a command may print a secret: only to an interactive terminal, never to a log or redirected output.
 */
public sealed interface TerminalAccess {

    record Available(PrintWriter writer) implements TerminalAccess {

        public Available {
            Objects.requireNonNull(writer, "writer");
        }
    }

    record Unavailable(String reason) implements TerminalAccess {

        public Unavailable {
            Objects.requireNonNull(reason, "reason");
        }
    }
}
