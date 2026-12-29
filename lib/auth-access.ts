import { eq } from "drizzle-orm"
import { db } from "@/db"
import { user } from "@/db/schema"
import { auth } from "@/lib/auth"
import {
  evaluateAccountAccess,
  type AccountAccessDecision,
  type AuthAccountRecord,
} from "@/lib/auth-routing"

export type { AccountAccessDecision }
import { withTransientRetry } from "@/lib/transient-retry"

export type AuthAccountLoader = (
  userId: string
) => Promise<AuthAccountRecord | null>

/**
 * Wrapper avec timeout pour chaque tentative de requête DB.
 * Timeout court (3s) pour respecter le budget Vercel (10s total).
 */
async function withTimeoutPerAttempt<T>(
  operation: () => Promise<T>,
  ms: number
): Promise<T> {
  return Promise.race([
    operation(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout après ${ms}ms`)), ms)
    ),
  ])
}

export async function loadAuthAccountById(
  userId: string
): Promise<AuthAccountRecord | null> {
  const [account] = await withTransientRetry(async () =>
    withTimeoutPerAttempt(
      () =>
        db
          .select({
            id: user.id,
            role: user.role,
            emailVerified: user.emailVerified,
            isActive: user.isActive,
            mustChangePassword: user.mustChangePassword,
          })
          .from(user)
          .where(eq(user.id, userId))
          .limit(1),
      3000
    ),
    { attempts: 1, delayMs: 0 }
  )

  return account ?? null
}

export async function getAuthenticatedAccountAccess(
  requestHeaders: Headers,
  loadAccount: AuthAccountLoader = loadAuthAccountById
): Promise<AccountAccessDecision> {
  try {
    // Une erreur réseau transitoire ne doit pas être traitée comme une session
    // invalide : elle redirigerait vers /connexion un utilisateur connecté.
    // Timeout court pour respecter le budget Vercel.
    const session = await withTransientRetry(async () =>
      withTimeoutPerAttempt(
        () => auth.api.getSession({ headers: requestHeaders }),
        3000
      ),
      { attempts: 1, delayMs: 0 }
    )
    const userId = session?.user?.id
    if (!userId) {
      return { status: "unauthenticated" }
    }

    let account: AuthAccountRecord | null = null
    try {
      account = await loadAccount(userId)
    } catch {
      // Échec de lecture du compte utilisateur : on considère l'accès comme
      // une erreur de session, sans faire planter le rendu de la page.
      return { status: "session_error" }
    }
    return evaluateAccountAccess(account)
  } catch {
    // Toute erreur (connexion Neon, table session manquante, timeout, etc.)
    // retourne une décision d'erreur de session. Jamais d'erreur levée :
    // la page appelante doit pouvoir rediriger ou afficher un état dégradé.
    return { status: "session_error" }
  }
}
