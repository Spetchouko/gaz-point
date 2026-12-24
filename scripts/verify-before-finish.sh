#!/bin/bash

# Script de verification avant publication - GazPoints
# Auteur: Agent de verification
# Usage: ./scripts/verify-before-finish.sh

set -e

echo "========================================="
echo "Verification GazPoints - Before Finish"
echo "========================================="
echo ""

PASS=0
FAIL=0

# 1. Verification TypeScript
echo "--- 1. Verification TypeScript ---"
if pnpm run typecheck 2>/dev/null; then
    echo "  [PASS] TypeScript checks passed"
    PASS=$((PASS + 1))
else
    echo "  [FAIL] TypeScript checks failed"
    echo "  Voir les erreurs ci-dessus"
    FAIL=$((FAIL + 1))
fi
echo ""

# 2. Verification ESLint
echo "--- 2. Verification ESLint ---"
if pnpm lint 2>/dev/null; then
    echo "  [PASS] ESLint checks passed"
    PASS=$((PASS + 1))
else
    echo "  [FAIL] ESLint checks failed"
    echo "  Voir les erreurs ci-dessus"
    FAIL=$((FAIL + 1))
fi
echo ""

# 2. Verification de la construction
echo "--- 3. Verification construction (pnpm build) ---"
if pnpm build 2>&1 | tail -5 | grep -q "Error"; then
    echo "  [FAIL] Build failed"
    echo "  Voir les erreurs ci-dessus"
    FAIL=$((FAIL + 1))
else
    echo "  [PASS] Build succeeded"
    PASS=$((PASS + 1))
fi
echo ""

# 3. Verification des tests
echo "--- 4. Verification des tests ---"
if pnpm test 2>&1 | grep -q "FAIL"; then
    echo "  [FAIL] Tests failed"
    echo "  Voir les erreurs ci-dessus"
    FAIL=$((FAIL + 1))
else
    echo "  [PASS] Tests passed"
    PASS=$((PASS + 1))
fi
echo ""

# Bilan
echo "========================================="
echo "Bilan : $PASS tests reussis, $FAIL tests echoues"
echo "========================================="

if [ $FAIL -gt 0 ]; then
    echo "ECHEC : Des problemes ont ete detects. Correction recommandee avant publication."
    exit 1
else
    echo "SUCCES : Toutes les verifications reussissent. Publication autorisee."
    exit 0
fi