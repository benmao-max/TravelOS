#!/bin/bash
# 需要本機 PostgreSQL 15 以上;會建立並刪除暫用的叢集
set -e
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1); D=$(mktemp -d); HERE=$(cd "$(dirname "$0")" && pwd)
RUN=(); [ "$(id -u)" = 0 ] && { chown postgres "$D"; RUN=(runuser -u postgres --); }
trap '"${RUN[@]}" "$BIN/pg_ctl" -D "$D/db" -m immediate stop >/dev/null 2>&1; rm -rf "$D"' EXIT
"${RUN[@]}" "$BIN/initdb" -D "$D/db" -U postgres -A trust >/dev/null
"${RUN[@]}" "$BIN/pg_ctl" -D "$D/db" -o "-k $D -c listen_addresses=''" -l "$D/log" -w start >/dev/null
psql -h "$D" -U postgres -f "$HERE/db.sql"
