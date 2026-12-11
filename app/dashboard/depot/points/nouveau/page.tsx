"use client"

import { useRouter } from "next/navigation"
import { DepotForm } from "@/app/_components/vendor/depot-form"
import { VendorLoadError } from "@/app/_components/vendor/vendor-load-error"
import { useDashboardSession } from "@/lib/auth-session"
import type { DepotFormValues } from "@/lib/depot-form-schema"
import { mapFormToDepot } from "@/lib/depot-form-schema"
import { toast } from "sonner"

export default function DepotCreatePage() {
  const router = useRouter()
  const { user, isLoading: sessionLoading } = useDashboardSession()

  if (sessionLoading) {
    return <div className="h-96 flex items-center justify-center text-muted-foreground">Chargement…</div>
  }

  if (!user) {
    return (
      <VendorLoadError
        message="Authentification requise."
        detail="Veuillez vous connecter pour créer un point de vente."
      />
    )
  }

  async function onSuccess(values: DepotFormValues) {
    const mapped = mapFormToDepot(values)

    const response = await fetch("/api/depot/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: mapped.name,
        district: mapped.district,
        address: mapped.address,
        phone: mapped.phone,
        brands: mapped.brands,
        formats: mapped.formats,
        deliveryEnabled: mapped.deliveryEnabled,
        deliveryFee: mapped.deliveryFee,
        deliveryDescription: mapped.deliveryDescription,
        exchangeEnabled: mapped.exchangeEnabled,
        consigneEnabled: mapped.consigneEnabled,
        consigneTarifs: mapped.consigneTarifs,
        gasSaleEnabled: mapped.gasSaleEnabled,
        gasSaleTarifs: mapped.gasSaleTarifs,
        isActive: mapped.isActive,
      }),
    })
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: string
      } | null
      throw new Error(payload?.error || "Erreur lors de la création")
    }
    const data = await response.json()
    const newDepot = data.point
    toast.success("Point de vente créé avec succès")
    router.push(`/dashboard/depot/points/${newDepot.id}`)
    router.refresh()
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl space-y-4">
      <DepotForm
        mode="create"
        onSuccess={onSuccess}
        cancelHref="/dashboard/depot/points"
      />
    </div>
  )
}
