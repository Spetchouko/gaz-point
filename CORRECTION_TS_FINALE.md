Correction TypeScript Finale - GazPoints

Erreur corrigée : TS2769: No overload matches this call

Fichier : app/api/reservation/my/route.ts, ligne 114

Problème : eq() avec null sur colonne timestamp Drizzle

Corrections :
1. Import isNull ajouté : import { eq, desc, and, count, lt, ilike, gte, isNull } from "drizzle-orm"
2. Condition corrigée : isNull(reservation.clientHiddenAt) au lieu de eq(reservation.clientHiddenAt, null)

Résultat : Erreur TypeScript résolue, logique métier préservée.