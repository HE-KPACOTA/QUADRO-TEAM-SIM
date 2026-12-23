#!/bin/bash
# Client only. Never copy credentials or server configuration into a release.
set -euo pipefail
cd_from=$(cd -P -- "$(dirname "$0")" && pwd)
exec python3 "$cd_from/deploy_release.py" "$@"
