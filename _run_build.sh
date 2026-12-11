#!/usr/bin/env bash
set -uo pipefail
export PATH="$HOME/.nvm/versions/node/v20.20.2/bin:$PATH"
cd /home/solomon/gaz-point || exit 1
echo "node: $(node --version)"
echo "=== BUILD START ==="
$HOME/.local/share/pnpm/bin/pnpm build > /home/solomon/gaz-point/build_out.txt 2>&1
echo "BUILD_EXIT=$?" >> /home/solomon/gaz-point/build_out.txt
echo "=== BUILD DONE ==="
