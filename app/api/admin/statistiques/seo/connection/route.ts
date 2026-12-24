import { NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { getSearchConsoleConfig, listSearchConsoleSites } from "@/lib/analytics/search-console"

export const dynamic = "force-dynamic"

/**
 * POST /api/admin/statistiques/seo/connection
 * Vérifie que les identifiants Google Search Console configurés permettent
 * réellement de lister les propriétés autorisées. Ne stocke et ne renvoie
 * aucun secret : uniquement le statut et les URL de propriétés.
 */
export async function POST() {
  try {
    const staff = await requireModuleApi("statistiques")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const config = getSearchConsoleConfig()
    if (!config.configured) {
      return NextResponse.json(
        { status: "not_configured", config },
        { status: 200 }
      )
    }

    const result = await listSearchConsoleSites()
    if (result.status === "ok") {
      return NextResponse.json({
        status: "ok",
        siteUrl: config.siteUrl,
        sites: result.sites,
      })
    }
    if (result.status === "not_configured") {
      return NextResponse.json({ status: "not_configured", config })
    }
    return NextResponse.json({ status: "error", message: result.message }, { status: 502 })
  } catch (error) {
    console.error("[admin/statistiques/seo/connection] error:", error)
    return NextResponse.json(
      { status: "error", message: "Erreur lors du test de connexion" },
      { status: 500 }
    )
  }
}
