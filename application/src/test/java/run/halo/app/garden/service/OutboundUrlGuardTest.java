package run.halo.app.garden.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.InetAddress;
import java.net.URI;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.web.server.ResponseStatusException;

class OutboundUrlGuardTest {

    private final OutboundUrlGuard guard = new OutboundUrlGuard();

    @ParameterizedTest
    @ValueSource(
            strings = {
                "http://127.0.0.1/v1/models",
                "http://169.254.169.254/latest/meta-data",
                "http://10.0.0.1/v1/models",
                "http://localhost/v1/models",
                "file:///etc/passwd"
            })
    void shouldBlockPrivateAddressesAndUnsupportedSchemes(String url) {
        assertThatThrownBy(() -> guard.validate(URI.create(url)).block())
                .isInstanceOf(ResponseStatusException.class)
                .extracting(error ->
                        ((ResponseStatusException) error).getStatusCode().value())
                .isEqualTo(400);
    }

    @Test
    void shouldBlockPrivateResolvedAddresses() throws Exception {
        assertThat(OutboundUrlGuard.isBlocked(InetAddress.getByName("192.168.1.1")))
                .isTrue();
        assertThat(OutboundUrlGuard.isBlocked(InetAddress.getByName("100.64.0.1")))
                .isTrue();
        assertThat(OutboundUrlGuard.isBlocked(InetAddress.getByName("fc00::1"))).isTrue();
        assertThat(OutboundUrlGuard.isBlocked(InetAddress.getByName("198.18.0.157")))
                .isFalse();
        assertThat(OutboundUrlGuard.isBlocked(InetAddress.getByName("8.8.8.8"))).isFalse();
    }
}
