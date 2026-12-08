# H2 Pre-PostgreSQL Backups

Created on 2026-12-08 before migrating local `personal-blog-preview` from H2 (`2.5.252`) to PostgreSQL 17.

## Files

- `h2-records-snapshot.json`: Readable JSON snapshot of the original test records exported from Halo (`3` posts, `3` single pages, `6` garden memos, `13` bookmarks in `3` groups, garden profile, and `primary` menu). Safe to keep as test seed reference.
- `h2-pre-pg-backup.zip` *(gitignored)*: Native Halo full backup generated via `POST /apis/migration.halo.run/v1alpha1/backups` (`backup-zaxabx03`), restorable into any fresh PostgreSQL/MySQL/MariaDB instance via **Console → 系统 → 备份 / 恢复** (`POST /apis/console.api.migration.halo.run/v1alpha1/restorations`).
- `h2-volume-snapshot.tar.gz` *(gitignored)*: Cold archive of the original Docker volume `personal-blog-data` (`/root/.halo2`, including `db/halo-next.mv.db`).

## Local & Server PostgreSQL Compose

```bash
cp .env.example .env
# Edit .env (set HALO_DB_PASSWORD, HALO_PORT=8090 on server)
docker compose up -d
```
