#!/usr/bin/env bash
cd /home/solomon/gaz-point
for k in NEXT_PUBLIC_SITE_URL DATABASE_URL; do
  if grep -q "^$k=..*" .env .env.local 2>/dev/null; then
    echo "$k: defini"
  else
    echo "$k: absent ou vide"
  fi
done
echo "--- clés CAMPAY actuelles (noms uniquement) ---"
grep -hoE '^[[:space:]]*CAMPAY_[A-Z_]*' .env .env.local 2>/dev/null | sort -u
echo "total: $(grep -h '^CAMPAY' .env .env.local 2>/dev/null | wc -l)"
