"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Mail, MapPin, Package, Phone, Save } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  VendorEmptyState,
  VendorErrorState,
  VendorNotice,
  VendorPageHeader,
  VendorSectionCard,
} from "@/app/_components/vendor/vendor-ui"
import { requestJson } from "@/lib/client-request"
import type { VendorDepotDto, VendorDepotTarifDto } from "@/lib/vendor-dashboard"
import { DepotServicesSection } from "@/app/_components/vendor/depot-services-section"
import { useServiceCatalog } from "@/app/_components/vendor/use-service-catalog"
import {
  MIN_DELIVERY_FEE_FCFA,
  MAX_DELIVERY_DESCRIPTION_LENGTH,
  mergeServiceCatalogValues,
  parseDeliveryFee,
} from "@/lib/vendor-service-catalog"
import {
  buildTarifPayload,
  depotTarifKey,
  emptyProposition,
  initPropositions,
  normalizePriceInput,
  reconcilePropositionIds,
  type TarifPayloadRow,
  type TarifPropositionDraft,
} from "@/lib/vendor-tarif-form"

type ServicesSaveResponse = {
  point?: {
    consigneTarifs?: VendorDepotTarifDto[]
    gasSaleTarifs?: VendorDepotTarifDto[]
  } | null
}

/**
 * Service activé : toute proposition entamée doit être complète et valide.
 * Service désactivé : seuls les tarifs déjà enregistrés et complets sont
 * conservés (les brouillons invisibles ne bloquent pas la sauvegarde).
 */
function resolveTarifsToSend(
  rows: TarifPropositionDraft[],
  enabled: boolean,
  label: string,
): TarifPayloadRow[] | { error: string } {
  const payload = buildTarifPayload(rows, label)
  if (payload.ok) return payload.tarifs
  if (!enabled) {
    const seen = new Set<string>()
    const kept: TarifPayloadRow[] = []
    for (const row of rows) {
      const brand = row.brand.trim()
      const format = row.format.trim()
      const price = normalizePriceInput(row.price)
      if (!row.id || !brand || !format || price === null) continue
      const key = depotTarifKey(brand, format)
      if (seen.has(key)) continue
      seen.add(key)
      kept.push({ id: row.id, brand, format, price, isActive: row.isActive !== false })
    }
    return kept
  }
  return { error: payload.message }
}

function cleanDeliveryFeeInput(value: string): number {
  return Number(value.replace(/[\s ']/g, "").replace(",", "."))
}

export function VendorServicesManager({ depot }: { depot: VendorDepotDto | null }) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [deliveryEnabled, setDeliveryEnabled] = useState(depot?.deliveryEnabled ?? false)
  const [deliveryFee, setDeliveryFee] = useState(
    depot && depot.deliveryFee > 0 ? String(depot.deliveryFee) : "1000",
  )
  const [deliveryDescription, setDeliveryDescription] = useState(depot?.deliveryDescription ?? "")
  const [exchangeEnabled, setExchangeEnabled] = useState(
    depot ? (depot.exchangeEnabled ?? depot.consigneEnabled ?? false) : false,
  )
  const [gasSaleEnabled, setGasSaleEnabled] = useState(depot?.gasSaleEnabled ?? false)

  const [exchangePropositions, setExchangePropositions] = useState<TarifPropositionDraft[]>(
    () => initPropositions(depot?.consigneTarifs),
  )
  const [gasSalePropositions, setGasSalePropositions] = useState<TarifPropositionDraft[]>(
    () => initPropositions(depot?.gasSaleTarifs),
  )

  const { brands: catalogBrands, formats: catalogFormats, addCatalogValue } = useServiceCatalog()

  // Confirmation du retrait d'un tarif déjà enregistré (le retrait masque le
  // tarif côté client, il n'est jamais supprimé de la base).
  const [pendingDelete, setPendingDelete] = useState<{
    service: "exchange" | "gasSale"
    key: string
  } | null>(null)

  // Aucun resync en phase de rendu : l'état local est la source de vérité du
  // formulaire. Le serveur n'est réintégré que lorsque la prop `depot` change
  // réellement (refresh du routeur après sauvegarde, changement de dépôt), et
  // uniquement pour adopter les identifiants — jamais pour écraser la saisie.
  const lastDepotIdRef = useRef<string | null>(depot?.id ?? null)
  const lastTarifSignatureRef = useRef<string>(
    JSON.stringify([depot?.consigneTarifs ?? [], depot?.gasSaleTarifs ?? []]),
  )

  useEffect(() => {
    if (!depot) return
    const tarifSignature = JSON.stringify([
      depot.consigneTarifs ?? [],
      depot.gasSaleTarifs ?? [],
    ])
    const idChanged = lastDepotIdRef.current !== depot.id
    const tarifsChanged = lastTarifSignatureRef.current !== tarifSignature
    lastDepotIdRef.current = depot.id
    lastTarifSignatureRef.current = tarifSignature
    if (!idChanged && !tarifsChanged) return

    if (idChanged) {
      // Autre dépôt : réinitialisation complète, services compris.
      setDeliveryEnabled(depot.deliveryEnabled)
      setDeliveryFee(depot.deliveryFee > 0 ? String(depot.deliveryFee) : "1000")
      setDeliveryDescription(depot.deliveryDescription ?? "")
      setExchangeEnabled(depot.exchangeEnabled ?? depot.consigneEnabled ?? false)
      setGasSaleEnabled(depot.gasSaleEnabled)
      setExchangePropositions(initPropositions(depot.consigneTarifs))
      setGasSalePropositions(initPropositions(depot.gasSaleTarifs))
      return
    }
    // Même dépôt, données rafraîchies : on adopte les ids renvoyés par le
    // serveur en conservant les valeurs locales (y compris en cours de saisie).
    setExchangePropositions((rows) => reconcilePropositionIds(rows, depot.consigneTarifs))
    setGasSalePropositions((rows) => reconcilePropositionIds(rows, depot.gasSaleTarifs))
  }, [depot])

  const setExchangeField = useCallback(
    (index: number, field: "brand" | "format" | "price", value: string) => {
      setExchangePropositions((prev) => {
        if (!prev[index]) return prev
        const next = [...prev]
        next[index] = { ...next[index], [field]: value }
        return next
      })
    },
    [],
  )

  const setGasSaleField = useCallback(
    (index: number, field: "brand" | "format" | "price", value: string) => {
      setGasSalePropositions((prev) => {
        if (!prev[index]) return prev
        const next = [...prev]
        next[index] = { ...next[index], [field]: value }
        return next
      })
    },
    [],
  )

  const doRemoveProposition = useCallback(
    (service: "exchange" | "gasSale", key: string) => {
      if (service === "exchange") {
        setExchangePropositions((prev) => prev.filter((row) => row.key !== key))
      } else {
        setGasSalePropositions((prev) => prev.filter((row) => row.key !== key))
      }
      setPendingDelete(null)
    },
    [],
  )

  const requestRemoveProposition = useCallback(
    (service: "exchange" | "gasSale", key: string) => {
      const rows = service === "exchange" ? exchangePropositions : gasSalePropositions
      const prop = rows.find((row) => row.key === key)
      if (!prop) return
      // Toute ligne peut être retirée, y compris la première. Un tarif déjà
      // enregistré demande une confirmation (le retrait le masquera).
      if (prop.id) {
        setPendingDelete({ service, key })
        return
      }
      doRemoveProposition(service, key)
    },
    [exchangePropositions, gasSalePropositions, doRemoveProposition],
  )

  const confirmDelete = useCallback(() => {
    if (!pendingDelete) return
    doRemoveProposition(pendingDelete.service, pendingDelete.key)
  }, [pendingDelete, doRemoveProposition])

  const deliveryFeeError = useMemo(() => {
    if (!deliveryEnabled) return undefined
    return parseDeliveryFee(deliveryFee) === null
      ? `Les frais de livraison doivent être d'au moins ${MIN_DELIVERY_FEE_FCFA} FCFA`
      : undefined
  }, [deliveryEnabled, deliveryFee])

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!depot) return
    setError(null)

    if (deliveryEnabled && parseDeliveryFee(deliveryFee) === null) {
      const message = `Les frais de livraison doivent être d'au moins ${MIN_DELIVERY_FEE_FCFA} FCFA`
      setError(message)
      toast.error(message)
      return
    }
    const fee = cleanDeliveryFeeInput(deliveryFee)
    if (!Number.isInteger(fee) || fee < 0 || fee > 10_000_000) {
      const message = "Les frais de livraison doivent être un montant entier positif."
      setError(message)
      toast.error(message)
      return
    }

    const description = deliveryDescription.trim().slice(0, MAX_DELIVERY_DESCRIPTION_LENGTH)

    const exchangeResult = resolveTarifsToSend(exchangePropositions, exchangeEnabled, "d'échange")
    if ("error" in exchangeResult) {
      toast.error(exchangeResult.error)
      return
    }
    const gasSaleResult = resolveTarifsToSend(gasSalePropositions, gasSaleEnabled, "de vente complète")
    if ("error" in gasSaleResult) {
      toast.error(gasSaleResult.error)
      return
    }

    void (async () => {
      setSaving(true)
      try {
        const data = await requestJson<ServicesSaveResponse>(
          `/api/depot/${depot.id}/services`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              deliveryEnabled,
              deliveryFee: fee,
              deliveryDescription: description || null,
              exchangeEnabled,
              gasSaleEnabled,
              exchangeTarifs: exchangeResult,
              gasSaleTarifs: gasSaleResult,
              // Les listes héritées (exchangeBrands, frais libres…) sont
              // absentes : le serveur conserve la configuration existante.
            }),
          },
        )
        // Adopte immédiatement les ids renvoyés par le serveur (les lignes
        // créées deviennent modifiables/masquables individuellement), puis
        // rafraîchit la page côté serveur.
        const savedPoint = data?.point
        if (savedPoint) {
          setExchangePropositions((rows) =>
            reconcilePropositionIds(rows, savedPoint.consigneTarifs),
          )
          setGasSalePropositions((rows) =>
            reconcilePropositionIds(rows, savedPoint.gasSaleTarifs),
          )
        }
        toast.success("Services mis à jour")
        router.refresh()
      } catch (saveError) {
        const message =
          saveError instanceof Error
            ? saveError.message
            : "Impossible d'enregistrer les services. Réessayez."
        setError(message)
        toast.error(message)
      } finally {
        setSaving(false)
      }
    })()
  }

  const tarifBrands = useMemo(
    () => mergeServiceCatalogValues(catalogBrands, depot?.brands),
    [catalogBrands, depot?.brands],
  )

  if (!depot) {
    return (
      <div className="space-y-4">
        <VendorPageHeader
          title="Mes services"
          description="Configurez les services proposés par votre point de vente."
        />
        <VendorSectionCard title="Aucun dépôt configuré">
          <VendorEmptyState
            icon={Package}
            title="Services indisponibles"
            description="Créez d'abord votre point de vente pour activer vos services."
            actions={
              <Button
                size="sm"
                render={<Link prefetch={false} href="/dashboard/depot/points/nouveau">Créer mon point de vente</Link>}
              />
            }
          />
        </VendorSectionCard>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <VendorPageHeader
        title="Mes services"
        description={`Services proposés par ${depot.name}`}
        actions={
          <Button
            variant="outline"
            size="sm"
            render={<Link prefetch={false} href={`/dashboard/depot/points/${depot.id}/modifier`}>Modifier le point de vente</Link>}
          />
        }
      />

      <VendorNotice>
        Activez chaque service indépendamment. Une configuration désactivée reste
        enregistrée mais n'est pas présentée aux clients.
      </VendorNotice>

      {error && (
        <VendorErrorState
          message={error}
          onRetry={() => formRef.current?.requestSubmit()}
        />
      )}

      <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
        <DepotServicesSection
          deliveryEnabled={deliveryEnabled}
          onDeliveryEnabledChange={setDeliveryEnabled}
          deliveryFee={deliveryFee}
          onDeliveryFeeChange={setDeliveryFee}
          deliveryFeeError={deliveryFeeError}
          deliveryDescription={deliveryDescription}
          onDeliveryDescriptionChange={setDeliveryDescription}
          exchange={{
            enabled: exchangeEnabled,
            onEnabledChange: setExchangeEnabled,
            propositions: exchangePropositions,
            onField: setExchangeField,
            onAdd: () => setExchangePropositions((prev) => [...prev, emptyProposition()]),
            onRemove: (key) => requestRemoveProposition("exchange", key),
            onToggleActive: (key) =>
              setExchangePropositions((prev) =>
                prev.map((row) => (row.key === key ? { ...row, isActive: !row.isActive } : row)),
              ),
          }}
          gasSale={{
            enabled: gasSaleEnabled,
            onEnabledChange: setGasSaleEnabled,
            propositions: gasSalePropositions,
            onField: setGasSaleField,
            onAdd: () => setGasSalePropositions((prev) => [...prev, emptyProposition()]),
            onRemove: (key) => requestRemoveProposition("gasSale", key),
            onToggleActive: (key) =>
              setGasSalePropositions((prev) =>
                prev.map((row) => (row.key === key ? { ...row, isActive: !row.isActive } : row)),
              ),
          }}
          brands={tarifBrands}
          formats={catalogFormats}
          onCreateCatalogValue={addCatalogValue}
          disabled={saving}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 shadow-sm">
          <p className="text-xs text-muted-foreground">
            Enregistrez pour rendre les services visibles sur votre fiche publique.
          </p>
          <Button type="submit" size="sm" disabled={saving} className="min-h-11 sm:min-h-8">
            <Save className="size-4" aria-hidden />
            {saving ? "Enregistrement…" : "Enregistrer les services"}
          </Button>
        </div>
      </form>

      {pendingDelete && (
        <Dialog open onOpenChange={() => setPendingDelete(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Retirer ce tarif ?</DialogTitle>
              <DialogDescription>
                Ce tarif est déjà enregistré. Le retirer le masquera côté clients
                — il restera visible dans votre tableau de bord et vous pourrez
                le réactiver à tout moment. Aucune donnée n'est supprimée.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" size="sm" onClick={() => setPendingDelete(null)} className="min-h-11 w-full justify-center sm:min-h-8 sm:w-auto">
                Annuler
              </Button>
              <Button variant="destructive" size="sm" onClick={confirmDelete} className="min-h-11 w-full justify-center sm:min-h-8 sm:w-auto">
                Masquer et retirer
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <VendorSectionCard
        title="Contact du dépôt"
        description="Ces informations sont affichées aux clients."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex items-start gap-2 rounded-lg border border-border p-3">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Adresse</p>
              <p className="truncate text-sm text-foreground">{depot.address}</p>
              <p className="text-xs text-muted-foreground">{depot.district}</p>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-border p-3">
            <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Téléphone</p>
              <p className="truncate text-sm text-foreground">{depot.phone ?? "Non renseigné"}</p>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-border p-3">
            <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Dépôt</p>
              <p className="truncate text-sm text-foreground">{depot.name}</p>
            </div>
          </div>
        </div>
      </VendorSectionCard>
    </div>
  )
}
