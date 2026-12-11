package run.halo.app.garden.endpoint;

import java.util.Map;
import lombok.Data;

@Data
public class LlmProbeRequest {
    private String url;
    private String method;
    private Map<String, String> headers;
    private String body;

    public LlmProbeRequest() {}

    public LlmProbeRequest(String url, String method, Map<String, String> headers, String body) {
        this.url = url;
        this.method = method;
        this.headers = headers;
        this.body = body;
    }
}
