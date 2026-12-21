import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card"
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
} from "@/components/ui/table"
import {
  AD_SLOTS,
  PUBLICITE_IMAGE_MAX_BYTES,
  PUBLICITE_IMAGE_MIME_TYPES,
  PUBLICITE_VIDEO_MAX_BYTES,
  PUBLICITE_VIDEO_MIME_TYPES,
  formatBytes,
} from "@/lib/publicite-config"
import { PUBLICITE_CACHE_TAG, PUBLICITE_CACHE_TTL } from "@/lib/publicite"

export const dynamic = "force-dynamic"

export default function ParametresPage() {
  return (
    <section className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">Paramètres publicitaires</h1>
        <p className="text-sm text-muted-foreground">
          Configuration active du moteur publicitaire GazPoints. Ces règles sont
          appliquées automatiquement côté serveur et côté affichage.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registre des emplacements</CardTitle>
          <CardDescription>
            Six emplacements stables : quatre sur le site public, un sur le
            tableau de bord client et un sur le tableau de bord vendeur.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Identifiant</TableHead>
                  <TableHead>Emplacement</TableHead>
                  <TableHead>Surface</TableHead>
                  <TableHead>Format</TableHead>
                  <TableHead>Discrétion</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {AD_SLOTS.map((slot) => (
                  <TableRow key={slot.id}>
                    <TableCell className="font-mono text-xs">{slot.id}</TableCell>
                    <TableCell>
                      <div className="font-medium">{slot.label}</div>
                      <div className="text-xs text-muted-foreground">
                        {slot.description}
                      </div>
                    </TableCell>
                    <TableCell className="capitalize">{slot.surface}</TableCell>
                    <TableCell className="capitalize">{slot.format}</TableCell>
                    <TableCell>{slot.discreet ? "Oui" : "Non"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Règles de diffusion</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>
              Une campagne n&apos;est diffusée que si elle est publiée (active ou
              programmée), non suspendue, dans sa fenêtre de dates et munie
              d&apos;un visuel valide.
            </p>
            <p>
              Chaque emplacement est indépendant : une campagne multi-emplacements
              apparaît sur chacun des emplacements ciblés, et un emplacement vide
              n&apos;affiche aucun élément ni espace réservé.
            </p>
            <p>
              Plusieurs campagnes sur un même emplacement alternent toutes les 6
              secondes, avec navigation manuelle, pause à l&apos;interaction et
              respect de la préférence « réduire les animations ». Une seule
              campagne reste statique.
            </p>
            <p>
              Les redirections n&apos;acceptent que les URL publiques http/https,
              ouvertes dans un nouvel onglet sécurisé.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cache & performances</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>
              Les campagnes sont mises en cache {PUBLICITE_CACHE_TTL} secondes et
              invalidées immédiatement à chaque création, modification,
              suspension, réactivation ou suppression.
            </p>
            <p>
              Tag de cache : <code className="text-xs">{PUBLICITE_CACHE_TAG}</code>.
              Une seule requête serveur alimente tous les emplacements de la page
              publique.
            </p>
            <p>
              Les visuels hors écran sont chargés à la demande ; les vidéos ne
              sont préchargées et lues que lorsqu&apos;elles sont visibles, et
              jamais si l&apos;utilisateur préfère réduire les animations.
            </p>
            <p>
              Les statistiques (impressions, clics, CTR) sont dédupliquées par
              visiteur et par jour, sans collecte sans consentement.
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Limites d&apos;import</CardTitle>
            <CardDescription>
              Aucune dimension n&apos;est imposée aux visuels ; seuls le format et
              le poids sont contrôlés.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="font-medium text-foreground">Images</p>
              <p className="text-muted-foreground">
                {PUBLICITE_IMAGE_MIME_TYPES.join(", ")} — max{" "}
                {formatBytes(PUBLICITE_IMAGE_MAX_BYTES)}
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground">Vidéos</p>
              <p className="text-muted-foreground">
                {PUBLICITE_VIDEO_MIME_TYPES.join(", ")} — max{" "}
                {formatBytes(PUBLICITE_VIDEO_MAX_BYTES)}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  )
}
