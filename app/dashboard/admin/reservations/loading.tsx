import Link from "next/link"
import { ArrowLeft, Package } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function AdminReservationsLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 animate-pulse">
        <div className="flex-1">
          <div className="h-8 w-3/4 rounded bg-muted" />
          <div className="h-4 w-1/3 rounded bg-muted mt-2" />
        </div>
        <Link href="/dashboard/admin">
          <Button variant="outline">
            <ArrowLeft className="size-4 mr-2" /> Retour
          </Button>
        </Link>
      </div>

      <div className="border rounded-xl bg-muted p-6 animate-pulse">
        <div className="flex items-center gap-2 mb-4">
          <div className="h-8 w-32 rounded bg-muted/50" />
          <div className="h-8 w-48 rounded bg-muted/50" />
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 rounded-xl bg-muted/50" />
          ))}
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground border-b">
                <th className="text-left py-3 px-4">Code</th>
                <th className="text-left py-3 px-4">Client</th>
                <th className="text-left py-3 px-4">Bouteille</th>
                <th className="text-left py-3 px-4">Point de vente</th>
                <th className="text-left py-3 px-4">Statut</th>
                <th className="text-left py-3 px-4">Réservée le</th>
                <th className="text-right py-3 px-4">Action</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5].map((i) => (
                <tr key={i} className="border-b animate-pulse">
                  <td className="py-3 px-4"><div className="h-4 w-24 rounded bg-muted" /></td>
                  <td className="py-3 px-4"><div className="h-4 w-32 rounded bg-muted" /></td>
                  <td className="py-3 px-4"><div className="h-4 w-24 rounded bg-muted" /></td>
                  <td className="py-3 px-4"><div className="h-4 w-32 rounded bg-muted" /></td>
                  <td className="py-3 px-4"><div className="h-5 w-16 rounded-full bg-muted" /></td>
                  <td className="py-3 px-4"><div className="h-4 w-24 rounded bg-muted" /></td>
                  <td className="py-3 px-4 text-right"><div className="h-4 w-20 rounded bg-muted" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
