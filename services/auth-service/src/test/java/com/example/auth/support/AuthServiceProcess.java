package com.example.auth.support;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import org.springframework.core.env.Environment;

import com.example.auth.AuthServiceApplication;

/**
 * Runs the service in a JVM of its own, on the database and signing keys of the test run, with its output either
 * redirected to a file or sent to a pseudo-terminal made by {@code script}, as an operator's terminal would be.
 */
public final class AuthServiceProcess {

    private static final Duration COMMAND_TIMEOUT = Duration.ofSeconds(120);
    private static final List<String> SETTINGS_OF_THE_TEST = List.of("spring.datasource.url",
        "spring.datasource.username", "spring.datasource.password", "app.security.jwt.private-key",
        "app.security.jwt.public-key");

    private AuthServiceProcess() {
    }

    public static Run withRedirectedOutput(Environment environment, Path folder, List<String> jvmOptions,
        List<String> commandArguments) throws IOException, InterruptedException {
        return run(javaCommand(environment, jvmOptions, commandArguments), folder);
    }

    public static Run inTerminal(Environment environment, Path folder, List<String> commandArguments)
        throws IOException, InterruptedException {
        return run(inPseudoTerminal(javaCommand(environment, List.of(), commandArguments)), folder);
    }

    // Every log line is written at DEBUG, so a key in any of them would show.
    private static List<String> javaCommand(Environment environment, List<String> jvmOptions,
        List<String> commandArguments) {
        List<String> command = new ArrayList<>();
        command.add(Path.of(System.getProperty("java.home"), "bin", "java").toString());
        command.addAll(jvmOptions);
        command.addAll(List.of("-cp", System.getProperty("java.class.path"), AuthServiceApplication.class.getName(),
            "--spring.profiles.active=test", "--spring.main.banner-mode=off", "--logging.level.com.example=DEBUG"));
        SETTINGS_OF_THE_TEST.forEach(name -> command.add("--" + name + "=" + environment.getProperty(name)));
        command.addAll(commandArguments);
        return command;
    }

    // macOS takes the command as arguments; util-linux, as on a Linux build server, takes one shell string.
    private static List<String> inPseudoTerminal(List<String> command) {
        if (System.getProperty("os.name").startsWith("Mac")) {
            return Stream.concat(Stream.of("script", "-q", "/dev/null"), command.stream()).toList();
        }
        String shellCommand = String.join(" ", command.stream()
            .map(word -> "'" + word.replace("'", "'\\''") + "'")
            .toList());
        return List.of("script", "-qec", shellCommand, "/dev/null");
    }

    private static Run run(List<String> command, Path folder) throws IOException, InterruptedException {
        Path output = folder.resolve("output.txt");
        Process process = new ProcessBuilder(command).directory(folder.toFile()).redirectErrorStream(true)
            .redirectOutput(output.toFile()).start();
        boolean exited = process.waitFor(COMMAND_TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        process.destroyForcibly();
        if (!exited) {
            throw new IllegalStateException("The command did not exit within " + COMMAND_TIMEOUT);
        }
        return new Run(process.exitValue(), Files.readString(output));
    }

    /**
     * The exit code and output of one run; log lines are the JSON objects, and anything else was printed.
     */
    public record Run(int exitCode, String output) {

        public List<String> printedLines() {
            return lines().filter(line -> !line.startsWith("{")).toList();
        }

        public List<String> logLines() {
            return lines().filter(line -> line.startsWith("{")).toList();
        }

        private Stream<String> lines() {
            return output.lines().map(String::strip).filter(line -> !line.isEmpty());
        }
    }
}
