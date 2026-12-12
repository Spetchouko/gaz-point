#!/usr/bin/env bash
set -uo pipefail
export PATH="$HOME/.nvm/versions/node/v20.20.2/bin:$PATH"
cd /home/solomon/gaz-point || exit 1
echo "node: $(node --version)"
echo "=== DRIZZLE GENERATE (local) ==="
./node_modules/.bin/drizzle-kit generate > /home/solomon/gaz-point/drizzle_generate_out.txt 2>&1
echo "DRIZZLE_GENERATE_EXIT=$?" >> /home/solomon/gaz-point/drizzle_generate_out.txt
echo "=== DRIZZLE DONE ==="
