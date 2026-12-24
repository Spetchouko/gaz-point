"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { DepotForm } from "@/app/_components/vendor/depot-form"
import { VendorLoadError } from "@/app/_components/vendor/vendor-load-error"
import { useDashboardSession } from "@/lib/auth-session"
import type { DepotFormValues } from "@/lib/depot-form-schema"
import { mapFormToDepot } from "@/lib/depot-form-schema"
import { toast } from "sonner"

export default function DepotEditPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const router = useRouter()
  const { user, isLoading: sessionLoading } = useDashboardSession()
  const userId = user?.id
  const [depot, setDepot] = useState<{
    id: string
    name: string
    district: string
    address: string
    phone: string | null
    brands: string[]
    formats: string[]
    isActive: boolean
    deliveryEnabled: boolean
    deliveryFee: number
    deliveryDescription: string | null
    exchangeEnabled: boolean
    gasSaleEnabled: boolean
    consigneTarifs: Array<{ id?: string; brand: string; format: string; price: number; isActive?: boolean }>
    gasSaleTarifs: Array<{ id?: string; brand: string; format: string; price: number; isActive?: boolean }>
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function loadDepot() {
      if (sessionLoading) return
      if (!userId) {
        setLoading(false)
        return
      }
      const { id } = await params
      try {
        setLoading(true)
        const response = await fetch(`/api/depot/${id}`, {
          headers: { Accept: "application/json" },
        })
        if (!response.ok) {
          if (response.status === 404) {
            setError("Point de vente introuvable.")
          } else {
            throw new Error("Impossible de charger le point de vente")
          }
          if (cancelled) return
          setLoading(false)
          return
        }
        const data = await response.json()
        if (cancelled) return
        const point = data.point
        setDepot({
          id: point.id,
          name: point.name,
          district: point.district,
          address: point.address,
          phone: point.phone ?? "",
          brands: point.brands ?? [],
          formats: point.formats ?? [],
          isActive: point.isActive,
          deliveryEnabled: Boolean(point.deliveryEnabled),
          deliveryFee: point.deliveryFee ?? 0,
          deliveryDescription: point.deliveryDescription ?? null,
          exchangeEnabled: Boolean(point.exchangeEnabled ?? point.consigneEnabled),
          gasSaleEnabled: Boolean(point.gasSaleEnabled),
          consigneTarifs: point.consigneTarifs ?? [],
          gasSaleTarifs: point.gasSaleTarifs ?? [],
        })
        setError(null)
      } catch (err) {
        if (cancelled) return
        console.error("[depot/edit/page] Erreur chargement:", err)
        setError(err instanceof Error ? err.message : "Impossible de charger le point de vente")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadDepot()
    return () => {
      cancelled = true
    }
  }, [userId, sessionLoading, params])

  if (sessionLoading) {
    return <div className="h-96 flex items-center justify-center text-muted-foreground">Chargement…</div>
  }

  if (!user) {
    return (
      <VendorLoadError
        message="Authentification requise."
        detail="Veuillez vous connecter pour modifier ce point de vente."
      />
    )
  }

  if (loading) {
    return <div className="h-96 flex items-center justify-center text-muted-foreground">Chargement…</div>
  }

  if (error) {
    return <VendorLoadError message={error} detail="Réessayez dans un instant." />
  }

  if (!depot) {
    return <VendorLoadError message="Point de vente introuvable." detail="" />
  }

  const depotId = depot.id

  async function onSuccess(values: DepotFormValues) {
    const mapped = mapFormToDepot(values)

    const response = await fetch(`/api/depot/${depotId}`, {
      method: "PATCH",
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
      throw new Error(payload?.error || "Erreur lors de la mise à jour")
    }
    toast.success("Point de vente mis à jour avec succès")
    router.push(`/dashboard/depot/points/${depotId}`)
    router.refresh()
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl space-y-4">
      <DepotForm
        mode="edit"
        initialValues={{
          name: depot.name,
          district: depot.district,
          address: depot.address,
          addressComplement: "",
          phone: depot.phone ?? "",
          brands: depot.brands,
          formats: depot.formats,
          isActive: depot.isActive,
          deliveryEnabled: depot.deliveryEnabled,
          deliveryFee: depot.deliveryFee > 0 ? String(depot.deliveryFee) : "1000",
          deliveryDescription: depot.deliveryDescription ?? "",
          exchangeEnabled: depot.exchangeEnabled,
          exchangeTarifs: depot.consigneTarifs,
          gasSaleEnabled: depot.gasSaleEnabled,
          gasSaleTarifs: depot.gasSaleTarifs,
        }}
        onSuccess={onSuccess}
        cancelHref={`/dashboard/depot/points/${depotId}`}
      />
    </div>
  )
}
