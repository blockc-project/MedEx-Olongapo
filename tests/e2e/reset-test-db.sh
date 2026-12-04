#!/usr/bin/env bash
# Builds a fresh, separate test database (medex_olongapo_test) from the project's SQL files.
# Your real demo database (medex_olongapo) is never touched.
set -e
cd "$(dirname "$0")/../.."
M="${MYSQL:-/c/xampp/mysql/bin/mysql.exe}"
TMP="$(mktemp -d)"
sed "s/medex_olongapo/medex_olongapo_test/g" database/medex_mysql_schema.sql > "$TMP/schema.sql"
sed "s/USE \`medex_olongapo\`/USE \`medex_olongapo_test\`/" database/medex_sample_data.sql > "$TMP/sample.sql"
"$M" -u root -e "DROP DATABASE IF EXISTS medex_olongapo_test"
"$M" -u root < "$TMP/schema.sql"
"$M" -u root medex_olongapo_test < "$TMP/sample.sql" 2>/dev/null
"$M" -u root -N -e "select concat('Test database ready: ', count(*), ' orders') from medex_olongapo_test.orders"
rm -rf "$TMP"
