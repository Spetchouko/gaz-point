#!/bin/bash
# Démarre le dev server Next.js avec Node 20 (nvm), en arrière-plan.
set -u
export PATH="$HOME/.nvm/versions/node/v20.20.2/bin:$PATH"
cd ~/gaz-point || exit 1
echo "node: $(node -v)"
exec node node_modules/next/dist/bin/next dev -p 3000
