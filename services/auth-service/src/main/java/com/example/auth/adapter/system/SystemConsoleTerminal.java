package com.example.auth.adapter.system;

import java.io.Console;

import org.springframework.stereotype.Component;

/**
 * Opens the terminal a command prints a secret to, as JAVA-44 allows for a new API key.
 */
@Component
public class SystemConsoleTerminal {

    // Java 21 returns null for redirected output only with its default console provider, which this property
    // replaces; Java 22 and later return a console either way, and need Console.isTerminal() instead.
    static final String CONSOLE_PROVIDER_PROPERTY = "jdk.console";

    public TerminalAccess open() {
        String provider = System.getProperty(CONSOLE_PROVIDER_PROPERTY);
        if (provider != null) {
            return new TerminalAccess.Unavailable(CONSOLE_PROVIDER_PROPERTY + " is set to " + provider);
        }
        Console console = System.console();
        if (console == null) {
            return new TerminalAccess.Unavailable("System.console() is null");
        }
        return new TerminalAccess.Available(console.writer());
    }
}
