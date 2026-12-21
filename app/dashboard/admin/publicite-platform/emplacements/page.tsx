import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { getAdminCampaigns, aggregateSlots } from "@/lib/publicite-admin"
import { MapPin } from "lucide-react"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

export default async function EmplacementsPage() {
  let slots: ReturnType<typeof aggregateSlots> = []
  let loadError: string | null = null

  try {
    const campaigns = await getAdminCampaigns()
    slots = aggregateSlots(campaigns)
  } catch (err) {
    console.error("[publicite-platform/emplacements] Erreur chargement:", err)
    loadError = "Impossible de charger les statistiques des emplacements."
  }

  return (
    <div className="p-6 space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold">Emplacements publicitaires</h1>
        <p className="text-sm text-muted-foreground">
          Registre central des 6 emplacements et de leurs campagnes
        </p>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {loadError}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Emplacements configurés</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {slots.map((slot) => (
              <Card key={slot.slotId} className="p-5">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 size-10 rounded bg-primary/10 flex items-center justify-center">
                    <MapPin className="size-5 text-primary" aria-hidden />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-foreground">
                      {slot.slotId}
                    </h3>
                    <p className="text-sm text-foreground/80">{slot.label}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {slot.description}
                    </p>
                  </div>
                </div>

                <dl className="mt-4 pt-4 border-t border-border grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Total</dt>
                    <dd className="font-semibold">{slot.totalCampaigns}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Actives</dt>
                    <dd
                      className={cn(
                        "font-semibold",
                        slot.activeCampaigns > 0
                          ? "text-success"
                          : "text-muted-foreground"
                      )}
                    >
                      {slot.activeCampaigns}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Programmées
                    </dt>
                    <dd className="font-semibold text-info">
                      {slot.scheduledCampaigns}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Suspendues</dt>
                    <dd className="font-semibold text-warning">
                      {slot.suspendedCampaigns}
                    </dd>
                  </div>
                </dl>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">
        Les données proviennent directement des campagnes enregistrées en base.
        Un emplacement sans campagne éligible n&apos;affiche rien côté public.
      </p>
    </div>
  )
}
