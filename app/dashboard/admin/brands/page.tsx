import { requireAdmin } from "@/lib/session"
import { getPendingBrands, approveBrand, rejectBrand, Brand } from "@/lib/brand-service"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AlertCircle, CheckCircle2, ShieldAlert } from "lucide-react"
import { toast } from "sonner"
import Link from "next/link"

export const dynamic = "force-dynamic"

export default async function AdminBrandsPage() {
  const user = await requireAdmin()

  let pending: Brand[] = []
  let loadError: string | null = null

  try {
    pending = await getPendingBrands()
  } catch {
    loadError = "Impossible de charger les marques en attente."
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Marques en attente
            </h1>
            <p className="text-muted-foreground mt-1">
              Validez ou rejetez les nouvelles marques proposées.
            </p>
          </div>
          <Link href="/dashboard/admin">
            <Button variant="outline">Retour</Button>
          </Link>
        </div>
        <Card className="border border-destructive/20 bg-destructive/5">
          <CardContent className="p-4">
            <AlertCircle className="size-4 mr-2 text-destructive" />
            <span className="text-sm text-destructive">{loadError}</span>
          </CardContent>
        </Card>
      </div>
    )
  }

  const handleApprove = async (id: string) => {
    const ok = await approveBrand(id)
    if (ok) {
      toast.success("Marque activée")
    } else {
      toast.error("Échec de l'activation")
    }
  }

  const handleReject = async (id: string) => {
    const ok = await rejectBrand(id)
    if (ok) {
      toast.success("Marque rejetée")
    } else {
      toast.error("Échec du rejet")
    }
  }

  const headerTitle =
    pending.length === 0 ? "Aucune marque en attente" : "Marques à valider"

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Marques en attente
          </h1>
          <p className="text-muted-foreground mt-1">
            Validez ou rejetez les nouvelles marques proposées par les vendeurs.
          </p>
        </div>
        <Link href="/dashboard/admin">
          <Button variant="outline">Retour</Button>
        </Link>
      </div>

      {pending.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{headerTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Aucune nouvelle marque n&rsquo;a été proposée pour validation.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{headerTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Marque</TableHead>
                  <TableHead className="text-center">Statut</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pending.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell>{b.name}</TableCell>
                    <TableCell className="text-center text-xs text-muted-foreground">
                      En attente
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => void handleApprove(b.id)}
                        className="mr-2"
                      >
                        <CheckCircle2 className="size-4 mr-1" />
                        Activer
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => void handleReject(b.id)}
                      >
                        <ShieldAlert className="size-4 mr-1" />
                        Rejeter
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
