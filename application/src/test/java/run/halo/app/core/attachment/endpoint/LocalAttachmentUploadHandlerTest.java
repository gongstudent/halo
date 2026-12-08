package run.halo.app.core.attachment.endpoint;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.params.provider.Arguments.arguments;
import static org.mockito.Mockito.*;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.core.io.buffer.DefaultDataBufferFactory;
import org.springframework.http.MediaType;
import org.springframework.web.server.ServerWebInputException;
import reactor.core.publisher.Flux;
import reactor.test.StepVerifier;
import run.halo.app.core.attachment.AttachmentRootGetter;
import run.halo.app.core.attachment.thumbnail.LocalThumbnailService;
import run.halo.app.core.extension.attachment.Attachment;
import run.halo.app.core.extension.attachment.Constant;
import run.halo.app.core.extension.attachment.Policy;
import run.halo.app.core.extension.attachment.endpoint.AttachmentHandler;
import run.halo.app.core.extension.attachment.endpoint.UploadOption;
import run.halo.app.extension.ConfigMap;
import run.halo.app.extension.Metadata;
import run.halo.app.infra.ExternalUrlSupplier;
import run.halo.app.infra.exception.FileSizeExceededException;
import run.halo.app.infra.exception.FileTypeNotAllowedException;
import run.halo.app.infra.properties.AttachmentProperties;
import run.halo.app.infra.properties.HaloProperties;

@ExtendWith(MockitoExtension.class)
class LocalAttachmentUploadHandlerTest {

    @InjectMocks
    LocalAttachmentUploadHandler uploadHandler;

    @Mock
    AttachmentRootGetter attachmentRootGetter;

    @Mock
    ExternalUrlSupplier externalUrlSupplier;

    @Mock
    LocalThumbnailService localThumbnailService;

    @Mock
    HaloProperties haloProperties;

    @TempDir
    Path attachmentRoot;

    AttachmentProperties attachmentProperties;

    static Clock clock = Clock.fixed(Instant.now(), ZoneId.systemDefault());

    @BeforeEach
    void setUp() {
        uploadHandler.setClock(clock);
        lenient().when(externalUrlSupplier.get()).thenReturn(URI.create("/"));
        attachmentProperties = new AttachmentProperties();
        lenient().when(haloProperties.getAttachment()).thenReturn(attachmentProperties);
    }

    public static Stream<Arguments> testUploadWithRenameStrategy() {
        return Stream.of(
                arguments("Random file name with length 10", """
                    {
                      "alwaysRenameFilename": true,
                      "renameStrategy": {
                        "method": "RANDOM",
                        "randomLength": 10
                      }
                    }
                    """, (Consumer<Attachment>) attachment -> {
                    var displayName = attachment.getSpec().getDisplayName();
                    assertTrue(displayName.startsWith("halo-"));
                    assertTrue(displayName.endsWith(".png"));
                    // halo-xxxxxx.png
                    assertEquals(4 + 10 + 5, displayName.length());
                    // fake-content
                    assertEquals(12L, attachment.getSpec().getSize());
                }),
                arguments("Random file name with length 10 but without original filename", """
                    {
                      "alwaysRenameFilename": true,
                      "renameStrategy": {
                        "method": "RANDOM",
                        "randomLength": 10,
                        "excludeOriginalFilename": true
                      }
                    }
                    """, (Consumer<Attachment>)
                        attachment -> {
                            var displayName = attachment.getSpec().getDisplayName();
                            assertFalse(displayName.startsWith("halo-"));
                            assertTrue(displayName.endsWith(".png"));
                            // halo-xxxxxx.png
                            assertEquals(10 + 4, displayName.length());
                            // fake-content
                            assertEquals(12L, attachment.getSpec().getSize());
                        }),
                arguments("Rename filename with UUID but exclude original filename", """
                    {
                      "alwaysRenameFilename": true,
                      "renameStrategy": {
                        "method": "UUID",
                        "excludeOriginalFilename": true
                      }
                    }
                    """, (Consumer<Attachment>)
                        attachment -> {
                            var displayName = attachment.getSpec().getDisplayName();
                            assertFalse(displayName.startsWith("halo-"));
                            assertTrue(displayName.endsWith(".png"));
                            // xxxxxx.png
                            assertEquals(36 + 4, displayName.length());
                            // fake-content
                            assertEquals(12L, attachment.getSpec().getSize());
                        }),
                arguments("Rename filename with UUID", """
                    {
                      "alwaysRenameFilename": true,
                      "renameStrategy": {
                        "method": "UUID",
                        "excludeOriginalFilename": false
                      }
                    }
                    """, (Consumer<Attachment>) attachment -> {
                    var displayName = attachment.getSpec().getDisplayName();
                    assertTrue(displayName.startsWith("halo-"));
                    assertTrue(displayName.endsWith(".png"));
                    // xxxxxx.png
                    assertEquals(5 + 36 + 4, displayName.length());
                    // fake-content
                    assertEquals(12L, attachment.getSpec().getSize());
                }),
                arguments("Rename filename with timestamp but without original filename", """
                    {
                        "alwaysRenameFilename": true,
                        "renameStrategy": {
                            "method": "TIMESTAMP",
                            "excludeOriginalFilename": true
                        }
                    }
                    """, (Consumer<Attachment>)
                        attachment -> {
                            var expect = clock.instant().toEpochMilli() + ".png";
                            assertEquals(expect, attachment.getSpec().getDisplayName());
                        }),
                arguments("Rename filename with timestamp", """
                    {
                        "alwaysRenameFilename": true,
                        "renameStrategy": {
                            "method": "TIMESTAMP"
                        }
                    }
                    """, (Consumer<Attachment>) attachment -> {
                    var expect = "halo-" + clock.instant().toEpochMilli() + ".png";
                    assertEquals(expect, attachment.getSpec().getDisplayName());
                }));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource
    void testUploadWithRenameStrategy(String name, String config, Consumer<Attachment> assertion) {
        assertNotNull(uploadHandler);
        var dataBufferFactory = new DefaultDataBufferFactory();
        var dataBuffer = dataBufferFactory.allocateBuffer(1024);
        dataBuffer.write("fake content".getBytes(StandardCharsets.UTF_8));
        var content = Flux.<DataBuffer>just(dataBuffer);

        var policy = new Policy();
        var policySpec = new Policy.PolicySpec();
        policy.setSpec(policySpec);
        policySpec.setTemplateName("local");

        var configMap = new ConfigMap();
        configMap.setData(Map.of("default", config));

        var uploadOption = UploadOption.from("halo.png", content, MediaType.IMAGE_PNG, policy, configMap);

        when(attachmentRootGetter.get()).thenReturn(attachmentRoot);
        uploadHandler
                .upload(uploadOption)
                .as(StepVerifier::create)
                .assertNext(attachment -> {
                    assertion.accept(attachment);
                    assertNotNull(attachment.getStatus().getPermalink());
                    assertNotNull(attachment.getStatus().getThumbnails());
                })
                .verifyComplete();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", ".", "..", "../halo.png", "nested/halo.png", "nested\\halo.png"})
    void shouldRejectInvalidFilename(String filename) {
        var uploadOption = UploadOption.from(filename, Flux.empty(), MediaType.IMAGE_PNG, createPolicy("local"), null);

        when(attachmentRootGetter.get()).thenReturn(attachmentRoot);
        uploadHandler
                .upload(uploadOption)
                .as(StepVerifier::create)
                .expectError(ServerWebInputException.class)
                .verify();
    }

    @Test
    void shouldRejectRenamedFilenameExceeding255Utf8Bytes() {
        var configMap = new ConfigMap();
        configMap.setData(Map.of("default", """
            {
              "alwaysRenameFilename": true,
              "renameStrategy": {
                "method": "RANDOM",
                "randomLength": 64
              }
            }
            """));
        var filename = "你".repeat(63) + ".png";
        var uploadOption =
                UploadOption.from(filename, Flux.empty(), MediaType.IMAGE_PNG, createPolicy("local"), configMap);

        when(attachmentRootGetter.get()).thenReturn(attachmentRoot);
        uploadHandler
                .upload(uploadOption)
                .as(StepVerifier::create)
                .expectError(ServerWebInputException.class)
                .verify();
    }

    @Test
    void shouldNotSetThumbnailsIfThumbnailIsDisabled() {
        attachmentProperties.getThumbnail().setDisabled(true);

        var dataBufferFactory = new DefaultDataBufferFactory();
        var dataBuffer = dataBufferFactory.allocateBuffer(1024);
        dataBuffer.write("fake content".getBytes(StandardCharsets.UTF_8));
        var content = Flux.<DataBuffer>just(dataBuffer);

        var policy = new Policy();
        var policySpec = new Policy.PolicySpec();
        policy.setSpec(policySpec);
        policySpec.setTemplateName("local");

        var uploadOption = UploadOption.from("halo.png", content, MediaType.IMAGE_PNG, policy, null);

        when(attachmentRootGetter.get()).thenReturn(attachmentRoot);
        uploadHandler
                .upload(uploadOption)
                .as(StepVerifier::create)
                .assertNext(attachment -> {
                    assertNotNull(attachment.getStatus().getPermalink());
                    assertNull(attachment.getStatus().getThumbnails());
                })
                .verifyComplete();
    }

    @Test
    void shouldGetPermalinkWhenUriContainsIllegalChars() {
        var attachment = new Attachment();
        attachment.setMetadata(new Metadata());
        attachment.getMetadata().setAnnotations(Map.of(Constant.URI_ANNO_KEY, "/path/with space.png"));
        var permalink = uploadHandler.doGetPermalink(attachment);
        assertTrue(permalink.isPresent());
        assertEquals("/path/with%20space.png", permalink.get().toASCIIString());
    }

    @Test
    void shouldDeleteWithThumbnails() {
        var deleteContext = Mockito.mock(AttachmentHandler.DeleteContext.class);
        when(deleteContext.policy()).thenReturn(createPolicy("local"));
        var attachment = createAttachment(Map.of(Constant.LOCAL_REL_PATH_ANNO_KEY, "path/to/file.png"));
        when(deleteContext.attachment()).thenReturn(attachment);
        when(attachmentRootGetter.get()).thenReturn(attachmentRoot);
        uploadHandler
                .delete(deleteContext)
                .as(StepVerifier::create)
                .expectNext(attachment)
                .verifyComplete();

        verify(this.localThumbnailService)
                .delete(attachmentRoot.resolve("path").resolve("to").resolve("file.png"));
    }

    @Test
    void shouldWriteFullContentOnceWhenMaxSizeAndAllowedTypesAreConfigured() throws IOException {
        byte[] pngBytes = new byte[] {
            (byte) 0x89,
            0x50,
            0x4E,
            0x47,
            0x0D,
            0x0A,
            0x1A,
            0x0A,
            0x00,
            0x00,
            0x00,
            0x0D,
            0x49,
            0x48,
            0x44,
            0x52,
            0x00,
            0x00,
            0x00,
            0x01,
            0x00,
            0x00,
            0x00,
            0x01,
            0x08,
            0x06,
            0x00,
            0x00,
            0x00,
            0x1F,
            0x15,
            (byte) 0xC4,
            (byte) 0x89
        };
        var dataBufferFactory = new DefaultDataBufferFactory();
        var dataBuffer = dataBufferFactory.allocateBuffer(pngBytes.length);
        dataBuffer.write(pngBytes);
        var subscriptions = new AtomicInteger();
        // Simulate a single-subscription content Flux (or shared DataBuffer) from WebFlux FilePart.
        var content = Flux.<DataBuffer>defer(() -> {
            if (subscriptions.incrementAndGet() > 1) {
                return Flux.error(new IllegalStateException("content subscribed more than once"));
            }
            return Flux.just(dataBuffer);
        });

        var configMap = new ConfigMap();
        configMap.setData(Map.of("default", """
            {
              "location": "",
              "maxFileSize": "200MB",
              "allowedFileTypes": ["IMAGE", "VIDEO", "AUDIO"]
            }
            """));
        var uploadOption =
                UploadOption.from("profile.png", content, MediaType.IMAGE_PNG, createPolicy("local"), configMap);

        when(attachmentRootGetter.get()).thenReturn(attachmentRoot);
        uploadHandler
                .upload(uploadOption)
                .as(StepVerifier::create)
                .assertNext(attachment -> {
                    assertEquals((long) pngBytes.length, attachment.getSpec().getSize());
                    assertEquals("/upload/profile.png", attachment.getStatus().getPermalink());
                })
                .verifyComplete();

        assertEquals(1, subscriptions.get());
        var storedPath = attachmentRoot.resolve("upload").resolve("profile.png");
        assertArrayEquals(pngBytes, Files.readAllBytes(storedPath));
        try (var files = Files.list(attachmentRoot.resolve("upload"))) {
            assertEquals(1, files.count());
        }
    }

    @Test
    void shouldRejectOversizedFileAndCleanupTempFiles() throws IOException {
        byte[] payload = new byte[2048];
        var dataBufferFactory = new DefaultDataBufferFactory();
        var dataBuffer = dataBufferFactory.allocateBuffer(payload.length);
        dataBuffer.write(payload);

        var configMap = new ConfigMap();
        configMap.setData(Map.of("default", """
            {
              "location": "",
              "maxFileSize": "1KB",
              "allowedFileTypes": ["ALL"]
            }
            """));
        var uploadOption = UploadOption.from(
                "oversized.bin",
                Flux.just(dataBuffer),
                MediaType.APPLICATION_OCTET_STREAM,
                createPolicy("local"),
                configMap);

        when(attachmentRootGetter.get()).thenReturn(attachmentRoot);
        uploadHandler
                .upload(uploadOption)
                .as(StepVerifier::create)
                .expectError(FileSizeExceededException.class)
                .verify();

        try (var files = Files.list(attachmentRoot.resolve("upload"))) {
            assertEquals(0, files.count());
        }
    }

    @Test
    void shouldRejectDisallowedFileTypeAndCleanupTempFiles() throws IOException {
        var dataBufferFactory = new DefaultDataBufferFactory();
        var dataBuffer = dataBufferFactory.allocateBuffer(64);
        dataBuffer.write("plain text payload".getBytes(StandardCharsets.UTF_8));

        var configMap = new ConfigMap();
        configMap.setData(Map.of("default", """
            {
              "location": "",
              "maxFileSize": "10MB",
              "allowedFileTypes": ["IMAGE"]
            }
            """));
        var uploadOption = UploadOption.from(
                "note.txt", Flux.just(dataBuffer), MediaType.TEXT_PLAIN, createPolicy("local"), configMap);

        when(attachmentRootGetter.get()).thenReturn(attachmentRoot);
        uploadHandler
                .upload(uploadOption)
                .as(StepVerifier::create)
                .expectError(FileTypeNotAllowedException.class)
                .verify();

        try (var files = Files.list(attachmentRoot.resolve("upload"))) {
            assertEquals(0, files.count());
        }
    }

    Attachment createAttachment(Map<String, String> annotations) {
        var attachment = new Attachment();
        attachment.setMetadata(new Metadata());
        attachment.getMetadata().setName("fake-attachment");
        attachment.getMetadata().setAnnotations(annotations);
        return attachment;
    }

    Policy createPolicy(String templateName) {
        var policy = new Policy();
        policy.setMetadata(new Metadata());
        policy.getMetadata().setName("fake-policy");
        policy.setSpec(new Policy.PolicySpec());
        policy.getSpec().setTemplateName(templateName);
        return policy;
    }
}
