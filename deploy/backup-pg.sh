#!/usr/bin/env bash
# Back up the Halo PostgreSQL database and Halo attachments, then prune old backups.
#
# Usage:
#   sudo ./deploy/backup-pg.sh
#
# Environment overrides:
#   BACKUP_DIR       Destination directory        (default: /var/backups/personal-blog)
#   RETENTION_DAYS   Delete backups older than N  (default: 14)
#   PG_CONTAINER     PostgreSQL container name    (default: personal-blog-postgres)
#   HALO_CONTAINER   Halo container name          (default: personal-blog-preview)
#   HALO_VOLUME      Halo data volume name        (default: personal_blog_personal_blog_halo2_pg)
#   POSTGRES_USER    Database user                (default: halo)
#   POSTGRES_DB      Database name                (default: halo)

set -Eeuo pipefail
umask 077

BACKUP_DIR="${BACKUP_DIR:-/var/backups/personal-blog}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
PG_CONTAINER="${PG_CONTAINER:-personal-blog-postgres}"
HALO_CONTAINER="${HALO_CONTAINER:-personal-blog-preview}"
HALO_VOLUME="${HALO_VOLUME:-personal_blog_personal_blog_halo2_pg}"
POSTGRES_USER="${POSTGRES_USER:-halo}"
POSTGRES_DB="${POSTGRES_DB:-halo}"

command -v docker >/dev/null 2>&1 || {
    echo "docker CLI is required" >&2
    exit 1
}

if ! [[ "${RETENTION_DAYS}" =~ ^[0-9]+$ ]] || (( RETENTION_DAYS < 1 )); then
    echo "RETENTION_DAYS must be a positive integer, got: ${RETENTION_DAYS}" >&2
    exit 1
fi

if ! docker inspect "${PG_CONTAINER}" >/dev/null 2>&1; then
    echo "PostgreSQL container not found: ${PG_CONTAINER}" >&2
    exit 1
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

timestamp="$(date +%Y%m%d-%H%M%S)"
db_file="${BACKUP_DIR}/halo-db-${timestamp}.dump"
attachments_file="${BACKUP_DIR}/halo2-${timestamp}.tar.gz"

dump_database() {
    echo "Dumping PostgreSQL from ${PG_CONTAINER}..."
    docker exec "${PG_CONTAINER}" \
        pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -Fc > "${db_file}"
}

archive_attachments() {
    echo "Archiving Halo attachments from volume ${HALO_VOLUME}..."
    if docker volume inspect "${HALO_VOLUME}" >/dev/null 2>&1; then
        docker run --rm \
            --network none \
            --entrypoint sh \
            -v "${HALO_VOLUME}:/source:ro" \
            -v "${BACKUP_DIR}:/backup" \
            "${HALO_IMAGE:-gongllh081/personal-blog:latest}" \
            -c 'tar -czf "/backup/$1" -C /source .' \
            _ "halo2-${timestamp}.tar.gz"
        return
    fi

    if docker inspect "${HALO_CONTAINER}" >/dev/null 2>&1; then
        echo "Volume ${HALO_VOLUME} not found; copying from container ${HALO_CONTAINER}."
        local staging
        staging="$(mktemp -d "${BACKUP_DIR}/.halo2-staging.XXXXXX")"
        if ! docker cp "${HALO_CONTAINER}:/root/.halo2/." "${staging}/"; then
            rm -rf "${staging}"
            echo "Failed to copy attachments from ${HALO_CONTAINER}" >&2
            return 1
        fi
        tar -czf "${attachments_file}" -C "${staging}" .
        rm -rf "${staging}"
        return
    fi

    echo "Neither volume ${HALO_VOLUME} nor container ${HALO_CONTAINER} exists" >&2
    return 1
}

cleanup_on_error() {
    rm -f "${db_file}" "${attachments_file}"
}
trap cleanup_on_error ERR

dump_database
archive_attachments

trap - ERR

echo "Pruning backups older than ${RETENTION_DAYS} days in ${BACKUP_DIR}."
find "${BACKUP_DIR}" -maxdepth 1 -type f \
    \( -name 'halo-db-*.dump' -o -name 'halo2-*.tar.gz' \) \
    -mtime "+${RETENTION_DAYS}" -print -delete

echo "Database backup: ${db_file}"
echo "Attachments backup: ${attachments_file}"
