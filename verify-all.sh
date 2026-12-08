#!/bin/bash
set -u
export PATH="$HOME/.nvm/versions/node/v20.20.2/bin:$PATH"
cd ~/gaz-point || exit 1

echo "=== Vendor Depot Tests ==="
npx tsx __tests__/vendor-depot-tests.ts > /tmp/vendor-depot-out.txt 2>&1
echo "Exit code: $?"
echo "--- Last line ---"
tail -1 /tmp/vendor-depot-out.txt
echo "--- Failures ---"
grep -c "FAIL" /tmp/vendor-depot-out.txt || echo "0 failures"

echo ""
echo "=== Vendor Tarif Tests ==="
npx tsx __tests__/vendor-tarif-tests.ts > /tmp/vendor-tarif-out.txt 2>&1
echo "Exit code: $?"
echo "--- Last line ---"
tail -1 /tmp/vendor-tarif-out.txt
echo "--- Failures ---"
grep -c "FAIL" /tmp/vendor-tarif-out.txt || echo "0 failures"

echo ""
echo "=== Typecheck (filtered) ==="
node node_modules/typescript/bin/tsc --noEmit 2>&1 | grep -E '^app/_components/vendor|^lib/vendor|^app/api/depot|^app/api/reservation' | head -20
echo "--- Typecheck exit ---"
echo $?

echo ""
echo "=== Build ==="
npx next build 2>&1 | tail -5
echo "--- Build exit ---"
echo $?
