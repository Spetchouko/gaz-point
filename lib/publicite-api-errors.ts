import "server-only"

type DbErrorLike = {
  message?: string
  code?: string
  detail?: string
  constraint?: string
  table?: string
  column?: string
  cause?: unknown
}

function asDbError(error: unknown): DbErrorLike {
  if (!error || typeof error !== "object") return {}
  const e = error as DbErrorLike & { cause?: unknown }
  const cause = e.cause && typeof e.cause === "object" ? (e.cause as DbErrorLike) : undefined
  return {
    message: e.message ?? cause?.message,
    code: e.code ?? cause?.code,
    detail: e.detail ?? cause?.detail,
    constraint: e.constraint ?? cause?.constraint,
    table: e.table ?? cause?.table,
    column: e.column ?? cause?.column,
    cause: e.cause,
  }
}

export function logPubliciteApiError(route: string, error: unknown, context?: Record<string, unknown>) {
  const db = asDbError(error)
  console.error(`[${route}] error`, {
    route,
    message: db.message ?? (error instanceof Error ? error.message : String(error)),
    code: db.code,
    constraint: db.constraint,
    table: db.table,
    column: db.column,
    detail: db.detail,
    context,
    stack: error instanceof Error ? error.stack : undefined,
    cause: db.cause instanceof Error ? { message: db.cause.message, stack: db.cause.stack } : db.cause,
  })
}

export function publiciteApiErrorResponse(route: string, error: unknown, fallback: string) {
  const db = asDbError(error)
  // Messages sûrs/actionnables côté client (pas de SQL, pas de stack).
  if (db.code === "42P01") {
    return {
      status: 503 as const,
      body: {
        error: "Le module publicitaire n'est pas prêt dans la base de données (migration manquante).",
        code: "DB_SCHEMA_MISSING",
      },
    }
  }
  if (db.code === "23505") {
    return {
      status: 409 as const,
      body: {
        error: "Conflit: une donnée identique existe déjà.",
        code: "DB_CONFLICT",
      },
    }
  }
  if (db.code === "23503") {
    return {
      status: 400 as const,
      body: {
        error: "Référence invalide: un emplacement ou une campagne liée est introuvable.",
        code: "DB_FOREIGN_KEY",
      },
    }
  }
  if (db.code === "23502") {
    return {
      status: 400 as const,
      body: {
        error: "Donnée obligatoire manquante pour enregistrer la campagne.",
        code: "DB_NOT_NULL",
      },
    }
  }
  if (db.code === "22P02" || db.code === "23514") {
    return {
      status: 400 as const,
      body: {
        error: "Format de donnée invalide.",
        code: "DB_INVALID_VALUE",
      },
    }
  }
  return {
    status: 500 as const,
    body: {
      error: fallback,
      code: "INTERNAL_ERROR",
    },
  }
}
