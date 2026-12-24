import { NextRequest, NextResponse } from "next/server"

/**
 * Ancienne route d'API « analytics ».
 * Le module a été renommé : on redirige les appels existants vers la nouvelle
 * API d'agrégation des statistiques afin de conserver la compatibilité.
 */
export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const target = new URL("/api/admin/statistiques/overview", req.nextUrl.origin)
  req.nextUrl.searchParams.forEach((value, key) => target.searchParams.set(key, value))
  return NextResponse.redirect(target, 308)
}
