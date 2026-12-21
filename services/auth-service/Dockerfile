# Image of auth-service. Build it from the repository root, since the service inherits java-parent from platform/java:
#   docker build -f services/auth-service/Dockerfile .

FROM eclipse-temurin:21-jdk AS build
WORKDIR /workspace
COPY platform/java platform/java
COPY services/auth-service service
WORKDIR /workspace/service
# Install the shared POMs as a developer machine does, then package without tests, which CI runs. The cache keeps
# downloads between builds, because Maven Central refuses an address that downloads too much.
RUN --mount=type=cache,target=/root/.m2 \
    ./mvnw --batch-mode --no-transfer-progress -f ../platform/java/java-bom/pom.xml install \
    && ./mvnw --batch-mode --no-transfer-progress -f ../platform/java/java-parent/pom.xml install \
    && ./mvnw --batch-mode --no-transfer-progress package -DskipTests \
    && cp target/*.jar /workspace/app.jar

FROM eclipse-temurin:21-jre
# The service writes its log to logs/ as well as to standard output, and does not start when it cannot.
RUN useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin app \
    && install --directory --owner=10001 /app/logs
WORKDIR /app
COPY --from=build /workspace/app.jar app.jar
# Group 1000 reads the secret files that Render mounts in /etc/secrets, where a deployment keeps the signing keys.
USER 10001:1000
# Every setting comes from the environment. This heap share is a default that JAVA_TOOL_OPTIONS replaces.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
EXPOSE 8082
ENTRYPOINT ["java", "-jar", "app.jar"]
