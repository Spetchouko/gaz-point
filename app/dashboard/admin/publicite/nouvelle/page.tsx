"use client";

import { AdminPageHeader } from "@/app/_components/dashboard/admin"
import { PubliciteSimpleForm } from "@/app/_components/publicite/PubliciteFormSimple"
import { toast } from "sonner"
import { useRouter } from "next/navigation"

export default function AdminPubliciteNouvellePage() {
  const router = useRouter()

  const handlePublish = async (values: {
    title: string
    linkUrl: string | null
    slot: string
    status: "draft" | "active" | "suspended"
    displayOrder: number
    imageDataUrl: string
  }) => {
    try {
      const res = await fetch("/api/admin/publicite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: values.title,
          description: null,
          image: values.imageDataUrl,
          linkUrl: values.linkUrl,
          slot: values.slot,
          status: values.status,
          startAt: null,
          endAt: null,
          duration: null,
          priority: 0,
          displayOrder: values.displayOrder,
          mode: "composed",
          campaignName: null,
        }),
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
        subtitle="Format 1200 × 150 px (8:1) — import et publication simplifiés"
        icon={<span className="size-5">📢</span>}
      />

      <PubliciteSimpleForm
        onPublish={handlePublish}
        onCancel={handleCancel}
      />
    </div>
  )
}
