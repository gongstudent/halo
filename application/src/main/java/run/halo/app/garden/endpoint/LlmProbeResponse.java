package run.halo.app.garden.endpoint;

public record LlmProbeResponse(int status, long latencyMs, String body, String contentType) {}
