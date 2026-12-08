#!/bin/bash
# Build Next.js avec Node 20 (nvm), le node système (18) est trop vieux.
set -u
export PATH="$HOME/.nvm/versions/node/v20.20.2/bin:$PATH"
cd ~/gaz-point || exit 1
echo "node: $(node -v)"
node node_modules/next/dist/bin/next build 2>&1 | tail -60
exit "${PIPESTATUS[0]}"
