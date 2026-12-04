import { NextRequest, NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import {
  availabilityDeleteResponse,
  deleteVendorAvailabilities,
} from "@/lib/vendor-availability-delete"

export async function POST(req: NextRequest) {
  const auth = await getProUser()
  if (!auth) {
    return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 401 })
  }
  if (auth.role !== "vendor") {
    return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
  }

  if (!(await hasVendorAccess(auth.user.id))) {
    return NextResponse.json(
      { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
      { status: 403 }
    )
  }

  const body = (await req.json().catch(() => null)) as { ids?: unknown } | null
  const result = await deleteVendorAvailabilities(auth.user.id, body?.ids)
  return availabilityDeleteResponse(result)
}
