#!/bin/bash
# Exécute toute la suite de tests du dépôt (équivalent de `pnpm test`),
# en contournant le shim pnpm Windows qui échoue sous WSL.
set -u
cd ~/gaz-point || exit 1

FILES=(
  __tests__/auth-routing-tests.ts
  __tests__/client-dashboard-tests.ts
  __tests__/csv-export-tests.ts
  __tests__/publicite-analytics-tests.ts
  __tests__/search-results-url-tests.ts
  __tests__/gas-brands-tests.ts
  __tests__/avis-tests.ts
  __tests__/disponibilite-overlay-tests.ts
  __tests__/publicite-rotation-tests.ts
  __tests__/vendor-availability-delete-tests.ts
  __tests__/vendor-depot-tests.ts
  __tests__/vendor-tarif-tests.ts
  __tests__/campay-payment-tests.ts
)

failed=0
for f in "${FILES[@]}"; do
  out=$(node node_modules/tsx/dist/cli.mjs "$f" 2>&1)
  code=$?
  if [ $code -ne 0 ]; then
    echo "FAIL $f"
    echo "$out" | tail -8
    failed=1
  else
    echo "OK   $f : $(echo "$out" | tail -1)"
  fi
done

if [ $failed -ne 0 ]; then
  echo "SUITE: FAILURE"
  exit 1
fi
echo "SUITE: SUCCESS"
