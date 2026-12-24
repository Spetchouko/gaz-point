import { requireModule } from "@/lib/session"
import { PubliciteNav } from "@/components/publicite/PlateformeNav"

export const dynamic = "force-dynamic"

export default async function PublicitePlatformLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requireModule("publicite")

  return (
    <div className="min-h-full">
      <PubliciteNav />
      <main className="pt-6 max-w-7xl mx-auto pb-12">{children}</main>
    </div>
  )
}
