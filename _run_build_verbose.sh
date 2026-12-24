#!/usr/bin/env bash
set -uo pipefail
export PATH="$HOME/.nvm/versions/node/v20.20.2/bin:$PATH"
cd /home/solomon/gaz-point || exit 1
echo "node: $(node --version)"
echo "=== BUILD START (verbose) ==="
NEXT_TELEMETRY_DISABLED=1 $HOME/.local/share/pnpm/bin/pnpm build 2>&1 | tee /home/solomon/gaz-point/build_verbose.txt
echo "BUILD_EXIT=${PIPESTATUS[0]}" | tee -a /home/solomon/gaz-point/build_verbose.txt
echo "=== BUILD DONE ==="
