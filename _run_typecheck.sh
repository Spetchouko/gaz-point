#!/usr/bin/env bash
set -uo pipefail
export PATH="$HOME/.nvm/versions/node/v20.20.2/bin:$PATH"
cd /home/solomon/gaz-point || exit 1
$HOME/.local/share/pnpm/bin/pnpm typecheck > /home/solomon/gaz-point/typecheck_out.txt 2>&1
echo "TYPECHECK_EXIT=$?" >> /home/solomon/gaz-point/typecheck_out.txt
