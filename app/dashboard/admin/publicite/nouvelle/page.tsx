"use client";

import { AdminPageHeader } from "@/app/_components/dashboard/admin"
import { PubliciteForm, type PubliciteFormValues } from "@/app/_components/publicite/PubliciteForm"
import { toast } from "sonner"
import { useRouter } from "next/navigation"

export default function AdminPubliciteNouvellePage() {
  const router = useRouter()

  const handlePublish = async (values: PubliciteFormValues) => {
    try {
      const res = await fetch("/api/admin/publicite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(values),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Échec de la publication")

      toast.success("Publication réussie", {
        description: "Votre publicité est désormais active et visible sur le site.",
      })

      router.push("/dashboard/admin/publicite")
      router.refresh()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur inattendue"
      toast.error("Erreur", { description: message })
      throw new Error(message)
    }
  }

  const handleCancel = () => {
    window.history.back()
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Nouvelle annonce publicitaire"
        subtitle="Format 1000 × 200 px (5:1) — formulaire complet avec prévisualisation temps réel"
        icon={<span className="size-5">📢</span>}
      />

      <PubliciteForm
        onPublish={handlePublish}
        onCancel={handleCancel}
        isEditing={false}
      />
    </div>
  )
}
