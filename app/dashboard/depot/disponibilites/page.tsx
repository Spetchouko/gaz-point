import Link from "next/link"
import { Package, Plus, ListChecks } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { VendorPageHeader } from "@/app/_components/vendor/vendor-ui"
import { requireVendor } from "@/lib/session"
import { getVendorDepot } from "@/lib/vendor-dashboard"

export const dynamic = "force-dynamic"

export default async function DisponibilitesLandingPage() {
  const user = await requireVendor()

  let depot: Awaited<ReturnType<typeof getVendorDepot>>
  try {
    depot = await getVendorDepot(user.id)
  } catch (err) {
    console.error("[depot/disponibilites] Chargement impossible:", err)
    return (
      <div className="space-y-4">
        <VendorPageHeader
          title="Mes disponibilités"
          description="Gérez la disponibilité de vos bouteilles de gaz"
        />
        <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-4">
          <p className="text-sm text-destructive">
            Impossible de charger les informations de votre dépôt.{" "}
            <Link href="/dashboard/depot/points/nouveau" className="underline hover:text-destructive">
              Créez votre point de vente
            </Link>
            pour commencer.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <VendorPageHeader
        title="Mes disponibilités"
        description="Publiez et gérez vos stocks de gaz pour vos clients"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {/* Carte 1 : Créer une nouvelle disponibilité */}
        <Card className="h-full transition-hover hover:border-primary/50 hover:shadow-md">
          <CardContent className="flex flex-col h-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex size-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Plus className="size-6" aria-hidden />
              </div>
              <div>
                <h3 className="font-semibold text-lg text-foreground">Créer une nouvelle disponibilité</h3>
                <p className="text-sm text-muted-foreground">Publiez une nouvelle disponibilité de gaz pour vos clients.</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground mb-4 flex-1">
              Renseignez la marque, le grammage, la quantité et le prix. La disponibilité sera immédiatement visible par les clients selon le statut choisi.
            </p>
            <Button
              size="sm"
              className="w-full mt-auto"
              render={
                <Link prefetch={false} href="/dashboard/depot/disponibilites/nouvelle">
                  <Plus className="size-4 mr-2" aria-hidden />
                  Créer une disponibilité
                </Link>
              }
            />
          </CardContent>
        </Card>

        {/* Carte 2 : Mes disponibilités enregistrées */}
        <Card className="h-full transition-hover hover:border-primary/50 hover:shadow-md">
          <CardContent className="flex flex-col h-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex size-12 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
                <ListChecks className="size-6" aria-hidden />
              </div>
              <div>
                <h3 className="font-semibold text-lg text-foreground">Mes disponibilités enregistrées</h3>
                <p className="text-sm text-muted-foreground">Consultez et gérez les disponibilités que vous avez déjà publiées.</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground mb-4 flex-1">
              Visualisez toutes vos références, modifiez les quantités et prix, publiez ou masquez une disponibilité, ou supprimez celles qui ne sont plus d&apos;actualit&e^e.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="w-full mt-auto"
              render={
                <Link prefetch={false} href="/dashboard/depot/disponibilites-enregistrees">
                  <Package className="size-4 mr-2" aria-hidden />
                  Voir mes disponibilités
                </Link>
              }
            />
          </CardContent>
        </Card>
      </div>

      {!depot && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-800">
            <strong>Aucun point de vente configuré :</strong> vous devez créer votre point de vente avant de pouvoir publier des disponibilités.
            <Button
              variant="link"
              size="sm"
              className="ml-2 h-auto p-0 text-amber-800 hover:text-amber-700"
              render={<Link prefetch={false} href="/dashboard/depot/points/nouveau">Créer mon point de vente</Link>}
            />
          </p>
        </div>
      )}
    </div>
  )
}