package run.halo.app.core.attachment.endpoint;

import static java.nio.file.StandardOpenOption.TRUNCATE_EXISTING;
import static java.nio.file.StandardOpenOption.WRITE;
import static run.halo.app.infra.utils.FileNameUtils.randomFileName;
import static run.halo.app.infra.utils.FileUtils.checkDirectoryTraversal;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.io.FilenameUtils;
import org.apache.commons.lang3.RandomStringUtils;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.core.io.buffer.DataBufferUtils;
import org.springframework.http.MediaType;
import org.springframework.http.codec.multipart.FilePart;
import org.springframework.stereotype.Component;
import org.springframework.util.CollectionUtils;
import org.springframework.util.StringUtils;
import org.springframework.util.unit.DataSize;
import org.springframework.web.server.ServerWebInputException;
import org.springframework.web.util.UriComponentsBuilder;
import reactor.core.Exceptions;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;
import reactor.util.retry.Retry;
import run.halo.app.core.attachment.AttachmentRootGetter;
import run.halo.app.core.attachment.ThumbnailSize;
import run.halo.app.core.attachment.thumbnail.LocalThumbnailService;
import run.halo.app.core.attachment.thumbnail.ThumbnailUtils;
import run.halo.app.core.extension.attachment.Attachment;
import run.halo.app.core.extension.attachment.Attachment.AttachmentSpec;
import run.halo.app.core.extension.attachment.Constant;
import run.halo.app.core.extension.attachment.Policy;
import run.halo.app.core.extension.attachment.endpoint.AttachmentHandler;
import run.halo.app.extension.ConfigMap;
import run.halo.app.extension.Metadata;
import run.halo.app.infra.FileCategoryMatcher;
import run.halo.app.infra.exception.AttachmentAlreadyExistsException;
import run.halo.app.infra.exception.FileSizeExceededException;
import run.halo.app.infra.exception.FileTypeNotAllowedException;
import run.halo.app.infra.properties.HaloProperties;
import run.halo.app.infra.utils.FileNameUtils;
import run.halo.app.infra.utils.FileTypeDetectUtils;
import run.halo.app.infra.utils.HaloUtils;
import run.halo.app.infra.utils.JacksonUtils;

@Slf4j
@Component
@RequiredArgsConstructor
class LocalAttachmentUploadHandler implements AttachmentHandler {

    private static final String UPLOAD_PATH = "upload";
    private static final int MAX_FILENAME_BYTES = 255;

    private final AttachmentRootGetter attachmentDirGetter;

    private final LocalThumbnailService localThumbnailService;

    private final HaloProperties haloProperties;

    private Clock clock = Clock.systemUTC();

    /**
     * Set clock for test.
     *
     * @param clock new clock
     */
    void setClock(Clock clock) {
        this.clock = clock;
    }

    @Override
    public Mono<Attachment> upload(UploadContext uploadOption) {
        return Mono.just(uploadOption)
                .filter(option -> this.shouldHandle(option.policy()))
                .flatMap(option -> {
                    var configMap = option.configMap();
                    var setting = Optional.ofNullable(configMap)
                            .map(ConfigMap::getData)
                            .map(data -> data.get("default"))
                            .map(json -> JacksonUtils.jsonToObject(json, PolicySetting.class))
                            .orElseGet(PolicySetting::new);

                    final var attachmentsRoot = attachmentDirGetter.get();
                    final var uploadRoot = attachmentsRoot.resolve(UPLOAD_PATH);
                    final var file = option.file();
                    final Path attachmentPath;
                    final String filename = getFilename(file.filename(), setting);
                    validateFilenameLength(filename);
                    if (StringUtils.hasText(setting.getLocation())) {
                        attachmentPath =
                                uploadRoot.resolve(setting.getLocation()).resolve(filename);
                    } else {
                        attachmentPath = uploadRoot.resolve(filename);
                    }
                    checkDirectoryTraversal(uploadRoot, attachmentPath);

                    return storeValidatedFile(file, attachmentPath, setting, true)
                            .map(path -> {
                                log.info("Wrote attachment {} into {}", filename, path);
                                // TODO check the file extension
                                var metadata = new Metadata();
                                metadata.setName(UUID.randomUUID().toString());
                                var relativePath =
                                        attachmentsRoot.relativize(path).toString();

                                var pathSegments = new ArrayList<String>();
                                pathSegments.add(UPLOAD_PATH);
                                for (Path p : uploadRoot.relativize(path)) {
                                    pathSegments.add(p.toString());
                                }

                                var uri = UriComponentsBuilder.newInstance()
                                        .pathSegment(pathSegments.toArray(String[]::new))
                                        .encode(StandardCharsets.UTF_8)
                                        .build()
                                        .toString();
                                metadata.setAnnotations(Map.of(
                                        Constant.LOCAL_REL_PATH_ANNO_KEY, relativePath,
                                        Constant.URI_ANNO_KEY, uri));
                                var spec = new AttachmentSpec();
                                spec.setSize(path.toFile().length());
                                spec.setMediaType(
                                        Optional.ofNullable(file.headers().getContentType())
                                                .map(MediaType::toString)
                                                .orElse(null));
                                spec.setDisplayName(path.getFileName().toString());
                                var attachment = new Attachment();
                                attachment.setMetadata(metadata);
                                attachment.setSpec(spec);

                                attachment.setStatus(new Attachment.AttachmentStatus());
                                doGetPermalink(attachment)
                                        .ifPresent(permalink ->
                                                attachment.getStatus().setPermalink(permalink.toASCIIString()));
                                var thumbnailLinks = doGetThumbnailLinks(attachment);
                                var thumbnails = thumbnailLinks.keySet().stream()
                                        .collect(Collectors.toMap(
                                                ThumbnailSize::name,
                                                size -> thumbnailLinks.get(size).toASCIIString()));
                                if (!thumbnails.isEmpty()) {
                                    attachment.getStatus().setThumbnails(thumbnails);
                                }
                                return attachment;
                            })
                            .onErrorMap(
                                    FileAlreadyExistsException.class,
                                    e -> new AttachmentAlreadyExistsException(e.getFile()));
                });
    }

    /**
     * Streams {@code file.content()} once into a sibling temporary file while enforcing size and media-type rules
     * before atomically moving it into place, avoiding multi-subscription or consumed {@link DataBuffer} read
     * positions.
     */
    private Mono<Path> storeValidatedFile(
            FilePart file, Path attachmentPath, PolicySetting setting, boolean renameIfExists) {
        var createTempFile = Mono.fromCallable(() -> {
                    var parent = attachmentPath.getParent();
                    Files.createDirectories(parent);
                    return Files.createTempFile(parent, ".halo-upload-", ".tmp");
                })
                .subscribeOn(Schedulers.boundedElastic());

        return Mono.usingWhen(
                createTempFile,
                tempFile -> DataBufferUtils.write(
                                enforceMaxFileSize(file.content(), setting.getMaxFileSize()),
                                tempFile,
                                WRITE,
                                TRUNCATE_EXISTING)
                        .then(validateFileType(tempFile, file.filename(), setting))
                        .then(moveToTarget(tempFile, attachmentPath, renameIfExists)),
                tempFile -> Mono.fromRunnable(() -> {
                            try {
                                Files.deleteIfExists(tempFile);
                            } catch (IOException e) {
                                log.warn("Failed to clean up temporary upload file {}", tempFile, e);
                            }
                        })
                        .subscribeOn(Schedulers.boundedElastic()));
    }

    private Flux<DataBuffer> enforceMaxFileSize(Flux<DataBuffer> content, DataSize maxSize) {
        if (maxSize == null || maxSize.toBytes() <= 0) {
            return content;
        }
        var maxBytes = maxSize.toBytes();
        var totalBytes = new AtomicLong();
        return content.<DataBuffer>handle((buffer, sink) -> {
                    if (totalBytes.addAndGet(buffer.readableByteCount()) > maxBytes) {
                        DataBufferUtils.release(buffer);
                        sink.error(new FileSizeExceededException(
                                "File size exceeds the maximum limit",
                                "problemDetail.attachment.upload.fileSizeExceeded",
                                new Object[] {maxSize.toKilobytes() + "KB"}));
                        return;
                    }
                    sink.next(buffer);
                })
                .doOnDiscard(DataBuffer.class, DataBufferUtils::release);
    }

    private Mono<Void> validateFileType(Path tempFile, String filename, PolicySetting setting) {
        if (CollectionUtils.isEmpty(setting.getAllowedFileTypes())) {
            return Mono.empty();
        }
        return Mono.<Void>fromRunnable(() -> {
                    String mimeType;
                    try (var inputStream = Files.newInputStream(tempFile)) {
                        mimeType = detectMimeType(inputStream, filename);
                    } catch (IOException e) {
                        log.warn("Failed to detect file type", e);
                        mimeType = "Unknown";
                    }
                    if (!FileTypeDetectUtils.isValidExtensionForMime(mimeType, filename)) {
                        throw new FileTypeNotAllowedException(
                                "File type is not allowed",
                                "problemDetail.attachment.upload.fileTypeNotMatch",
                                new Object[] {mimeType});
                    }
                    var detectedMimeType = mimeType;
                    var isAllow = setting.getAllowedFileTypes().stream()
                            .map(FileCategoryMatcher::of)
                            .anyMatch(matcher -> matcher.match(detectedMimeType));
                    if (!isAllow) {
                        throw new FileTypeNotAllowedException(
                                "File type is not allowed",
                                "problemDetail.attachment.upload.fileTypeNotSupported",
                                new Object[] {detectedMimeType});
                    }
                })
                .subscribeOn(Schedulers.boundedElastic());
    }

    private Mono<Path> moveToTarget(Path tempFile, Path targetPath, boolean renameIfExists) {
        return Mono.defer(() -> {
            final var pathRef = new AtomicReference<>(targetPath);
            return Mono.fromCallable(() -> Files.move(tempFile, pathRef.get()))
                    .subscribeOn(Schedulers.boundedElastic())
                    .retryWhen(Retry.max(3)
                            .filter(t -> renameIfExists && t instanceof FileAlreadyExistsException)
                            .doAfterRetry(signal -> {
                                var oldPath = pathRef.get();
                                var fileName = randomFileName(oldPath.toString(), 4);
                                pathRef.set(oldPath.resolveSibling(fileName));
                            }));
        });
    }

    private String detectMimeType(InputStream inputStream, String name) {
        try {
            return FileTypeDetectUtils.detectMimeType(inputStream, name);
        } catch (IOException e) {
            log.warn("Failed to detect file type", e);
            return "Unknown";
        }
    }

    @Override
    public Mono<Attachment> delete(DeleteContext deleteContext) {
        return Mono.just(deleteContext)
                .filter(context -> this.shouldHandle(context.policy()))
                .publishOn(Schedulers.boundedElastic())
                .doOnNext(context -> {
                    var attachment = context.attachment();
                    log.info(
                            "Trying to delete {} from local",
                            attachment.getMetadata().getName());
                    var annotations = attachment.getMetadata().getAnnotations();
                    if (annotations != null) {
                        var localRelativePath = annotations.get(Constant.LOCAL_REL_PATH_ANNO_KEY);
                        if (StringUtils.hasText(localRelativePath)) {
                            var attachmentsRoot = attachmentDirGetter.get();
                            var attachmentPath = attachmentsRoot.resolve(localRelativePath);
                            deleteAttachmentFile(attachmentPath);
                            deleteThumbnails(attachmentPath);
                        }
                    }
                })
                .map(DeleteContext::attachment);
    }

    @Override
    public Mono<URI> getPermalink(Attachment attachment, Policy policy, ConfigMap configMap) {
        if (!this.shouldHandle(policy)) {
            return Mono.empty();
        }
        return Mono.justOrEmpty(doGetPermalink(attachment));
    }

    @Override
    public Mono<URI> getSharedURL(Attachment attachment, Policy policy, ConfigMap configMap, Duration ttl) {
        return getPermalink(attachment, policy, configMap);
    }

    @Override
    public Mono<Map<ThumbnailSize, URI>> getThumbnailLinks(Attachment attachment, Policy policy, ConfigMap configMap) {
        if (!this.shouldHandle(policy)) {
            return Mono.empty();
        }

        return Mono.just(doGetThumbnailLinks(attachment));
    }

    protected Optional<URI> doGetPermalink(Attachment attachment) {
        var annotations = attachment.getMetadata().getAnnotations();
        if (annotations == null || !annotations.containsKey(Constant.URI_ANNO_KEY)) {
            return Optional.empty();
        }
        var uriStr = annotations.get(Constant.URI_ANNO_KEY);
        return Optional.of(HaloUtils.safeToUri(uriStr));
    }

    private Map<ThumbnailSize, URI> doGetThumbnailLinks(Attachment attachment) {
        if (isThumbnailDisabled()) {
            return Map.of();
        }
        if (attachment.getStatus() == null
                || !StringUtils.hasText(attachment.getStatus().getPermalink())) {
            return Map.of();
        }
        // Check media type first, then check file extension from permalink
        var supported = Optional.ofNullable(attachment.getSpec().getMediaType())
                .map(MediaType::parseMediaType)
                .map(ThumbnailUtils::isSupportedImage)
                .filter(Boolean::booleanValue)
                .or(() -> Optional.ofNullable(attachment.getStatus().getPermalink())
                        .map(permalink -> {
                            var path = URI.create(permalink).getPath();
                            return FilenameUtils.getExtension(path);
                        })
                        .map(ThumbnailUtils::isSupportedImage)
                        .filter(Boolean::booleanValue))
                .isPresent();
        if (!supported) {
            return Map.of();
        }
        var permalinkUri = URI.create(attachment.getStatus().getPermalink());
        return ThumbnailUtils.buildSrcsetMap(permalinkUri);
    }

    private boolean isThumbnailDisabled() {
        return haloProperties.getAttachment().getThumbnail().isDisabled();
    }

    private void deleteAttachmentFile(Path attachmentPath) {
        var attachmentsRoot = attachmentDirGetter.get();
        checkDirectoryTraversal(attachmentsRoot, attachmentPath);
        try {
            Files.deleteIfExists(attachmentPath);
            log.info("Deleted attachment file {}", attachmentPath);
        } catch (IOException e) {
            throw Exceptions.propagate(e);
        }
    }

    private void deleteThumbnails(Path attachmentPath) {
        this.localThumbnailService.delete(attachmentPath);
    }

    private boolean shouldHandle(Policy policy) {
        if (policy == null
                || policy.getSpec() == null
                || !StringUtils.hasText(policy.getSpec().getTemplateName())) {
            return false;
        }
        return "local".equals(policy.getSpec().getTemplateName());
    }

    private String getFilename(String filename, PolicySetting setting) {
        validateFilename(filename);
        if (!setting.isAlwaysRenameFilename()) {
            return filename;
        }
        var renameStrategy = setting.getRenameStrategy();
        if (renameStrategy == null) {
            return filename;
        }
        var renameMethod = renameStrategy.getMethod();
        if (renameMethod == null) {
            renameMethod = RenameMethod.RANDOM;
        }
        var excludeOriginalFilename = renameStrategy.isExcludeOriginalFilename();
        switch (renameMethod) {
            case TIMESTAMP -> {
                return FileNameUtils.renameFilename(
                        filename,
                        () -> {
                            var now = clock.instant();
                            return now.toEpochMilli() + "";
                        },
                        excludeOriginalFilename);
            }
            case UUID -> {
                return FileNameUtils.renameFilename(
                        filename, () -> UUID.randomUUID().toString(), excludeOriginalFilename);
            }
            default -> {
                return FileNameUtils.renameFilename(
                        filename,
                        () -> {
                            var length = renameStrategy.getRandomLength();
                            if (length < 8) {
                                length = 8;
                            } else if (length > 64) {
                                // The max filename length is 256, so we limit the random length to 64
                                // for most cases.
                                length = 64;
                            }
                            return RandomStringUtils.secure().nextAlphabetic(length);
                        },
                        excludeOriginalFilename);
            }
        }
    }

    private static void validateFilename(String filename) {
        if (!StringUtils.hasText(filename)
                || ".".equals(filename)
                || "..".equals(filename)
                || filename.indexOf('/') >= 0
                || filename.indexOf('\\') >= 0
                || filename.indexOf('\0') >= 0) {
            throw new ServerWebInputException("Filename must not be blank or contain path segments");
        }
    }

    private static void validateFilenameLength(String filename) {
        if (filename.getBytes(StandardCharsets.UTF_8).length > MAX_FILENAME_BYTES) {
            throw new ServerWebInputException("Filename must not exceed 255 bytes");
        }
    }

    @Data
    public static class PolicySetting {

        private String location;

        private DataSize maxFileSize;

        private Set<String> allowedFileTypes;

        private boolean alwaysRenameFilename;

        private RenameStrategy renameStrategy;

        public void setMaxFileSize(String maxFileSize) {
            if (!StringUtils.hasText(maxFileSize)) {
                return;
            }
            this.maxFileSize = DataSize.parse(maxFileSize);
        }
    }

    public enum RenameMethod {
        RANDOM,
        UUID,
        TIMESTAMP
    }

    @Data
    public static class RenameStrategy {

        private RenameMethod method;

        private int randomLength = 32;

        private boolean excludeOriginalFilename;
    }
}
