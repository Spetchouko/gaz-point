import { redirect } from "next/navigation"
import { VendorLoadError } from "@/app/_components/vendor/vendor-load-error"
import { VendorReviewManager } from "@/app/_components/vendor/vendor-review-manager"
import { getCurrentUser } from "@/lib/session"
import { getVendorReview } from "@/lib/vendor-dashboard"

export const dynamic = "force-dynamic"

/** Charge l'avis vendeur hors du rendu JSX pour isoler les erreurs de données. */
async function loadVendorReview(userId: string) {
  return getVendorReview(userId)
}

/** Espace « Donner mon avis », réservé aux vendeurs. */
export default async function AvisPage() {
  const user = await getCurrentUser()
  if (!user) redirect("/connexion")

  if (user.role !== "vendor") {
    redirect("/dashboard/avis")
  }

  let review: Awaited<ReturnType<typeof loadVendorReview>>
  try {
    review = await loadVendorReview(user.id)
  } catch (err) {
    console.error("[avis/vendeur] Chargement impossible:", err)
    return (
      <VendorLoadError
        message="Impossible de charger votre avis."
        detail="Vos données sont intactes. Réessayez dans un instant."
      />
    )
  }
  return <VendorReviewManager initialReview={review} />
}