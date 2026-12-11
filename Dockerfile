FROM eclipse-temurin:21-jre AS builder

WORKDIR /application
ARG JAR_FILE=/application/build/libs/*.jar
COPY ${JAR_FILE} application.jar
RUN java -Djarmode=tools -jar application.jar extract --layers --destination extracted

FROM eclipse-temurin:21-jre
LABEL maintainer="johnniang <johnniang@foxmail.com>"
LABEL org.opencontainers.image.title="Halo" \
      org.opencontainers.image.description="Halo, a powerful and easy-to-use open-source publishing platform."
WORKDIR /application
COPY --from=builder /application/extracted/dependencies/ ./
RUN rm -f /application/lib/h2-*.jar /application/lib/r2dbc-h2-*.jar
COPY --from=builder /application/extracted/spring-boot-loader/ ./
COPY --from=builder /application/extracted/snapshot-dependencies/ ./
COPY --from=builder /application/extracted/application/ ./

ENV JVM_OPTS="" \
    HALO_WORK_DIR="/root/.halo2" \
    SPRING_CONFIG_LOCATION="optional:classpath:/;optional:file:/root/.halo2/" \
    SPRING_PROFILES_ACTIVE="prod" \
    SPRING_R2DBC_URL="r2dbc:pool:postgresql://postgres:5432/halo" \
    SPRING_SQL_INIT_PLATFORM="postgresql" \
    TZ=Asia/Shanghai

RUN ln -sf /usr/share/zoneinfo/$TZ /etc/localtime \
    && echo $TZ > /etc/timezone

RUN java -XX:ArchiveClassesAtExit=application.jsa -Dspring.context.exit=onRefresh -jar application.jar --halo.work-dir=/tmp/halo2 --spring.main.lazy-initialization=true --spring.sql.init.mode=never --r2dbc.migrate.enable=false \
    && rm -rf /tmp/halo2

EXPOSE 8090

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD curl --silent --show-error --fail --max-time 4 http://127.0.0.1:8090/actuator/health/readiness >/dev/null || exit 1

ENTRYPOINT ["sh", "-c", "exec java ${JVM_OPTS} -XX:SharedArchiveFile=application.jsa -jar application.jar \"$@\"", "--"]
