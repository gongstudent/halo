package run.halo.app.garden;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

class GardenSecurityConfigTest {

    private static final Path MAIN_RESOURCES = Path.of("src/main/resources");

    @Test
    void shouldExposeOnlyConsoleRequiredActuatorEndpoints() throws IOException {
        var config = Files.readString(MAIN_RESOURCES.resolve("application.yaml"));

        assertThat(config).contains("include: \"health,info,globalinfo,startup,logfile,restart\"");
        assertThat(config).doesNotContain("include: \"*\"");
        assertThat(config).doesNotContain("access: unrestricted");
    }

    @Test
    void shouldPermitAnonymousLlmProbeCreation() throws IOException {
        var anonymousRole = Files.readString(MAIN_RESOURCES.resolve("extensions/role-template-anonymous.yaml"));

        assertThat(anonymousRole)
                .contains("nonResourceURLs: [\"/apis/api.garden.halo.run/v1alpha1/tools/llm-probe\"]")
                .contains("verbs: [\"create\"]");
    }
}
