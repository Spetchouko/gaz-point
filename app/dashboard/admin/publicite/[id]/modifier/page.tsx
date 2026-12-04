"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, Loader2, AlertCircle, CheckCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AdminPageHeader } from "@/app/_components/dashboard/admin"
import { PubliciteForm, type PubliciteFormValues } from "@/app/_components/publicite/PubliciteForm"
import { toast } from "sonner"

interface PubliciteItem {
  id: string
  title: string
  description: string | null
  image: string | null
  price: number | null
  priceLabel: string | null
  location: string | null
  phone: string | null
  linkUrl: string | null
  slot: string
  status: string
  startAt: string | null
  endAt: string | null
  duration: number | null
  priority: number
  displayOrder: number
  mode: "composed" | "full_banner"
  // Anciens champs (compatibilité)
  textAlign: "left" | "center" | "right" | null
  textColor: string | null
  backgroundOverlay: string | null
  imageFit: "cover" | "contain" | null
  titlePosition: string | null
  descriptionPosition: string | null
  // Nouveaux champs
  titleHAlign: "left" | "center" | "right" | null
  titleVAlign: "top" | "middle" | "bottom" | null
  titleFontSize: number | null
  titleColor: string | null
  titleVisible: boolean | null
  descHAlign: "left" | "center" | "right" | null
  descVAlign: "top" | "middle" | "bottom" | null
  descFontSize: number | null
  descColor: string | null
  descVisible: boolean | null
  ctaText: string | null
  ctaHAlign: "left" | "center" | "right" | null
  ctaVAlign: "top" | "middle" | "bottom" | null
  ctaBgColor: string | null
  ctaTextColor: string | null
  ctaVisible: boolean | null
  createdAt: string
  updatedAt: string
}

export default function AdminPubliciteModifierPage() {
  const params = useParams()
  const router = useRouter()
  const id = params.id as string

  const [publicite, setPublicite] = useState<PubliciteItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function loadPublicite() {
      try {
        setLoading(true)
        const res = await fetch(`/api/admin/publicite/${id}`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          credentials: "include",
        })
        if (!res.ok) throw new Error("Impossible de charger l'annonce")
        const data = await res.json()
        if (!cancelled) {
          setPublicite(data.publicite ?? data)
          setError(null)
        }
      } catch {
        if (!cancelled) setError("Impossible de charger l'annonce")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadPublicite()
    return () => { cancelled = true }
  }, [id])

  const handlePublish = async (values: PubliciteFormValues) => {
    try {
      // Préserver le statut actuel
      const currentStatus = publicite?.status ?? "draft"
      const submitValues = { ...values, status: currentStatus }

      const res = await fetch(`/api/admin/publicite/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(submitValues),
        credentials: "include",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Échec de la modification")

      toast.success("Publicité modifiée avec succès !", {
        description: "Vos modifications ont bien été enregistrées. Le statut de publication a été conservé.",
        icon: <CheckCircle className="size-5 text-green-600" />,
      })

      router.push("/dashboard/admin/publicite")
      router.refresh()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur lors de la modification"
      throw new Error(message)
    }
  }

  const handleCancel = () => {
    router.push("/dashboard/admin/publicite")
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <AdminPageHeader title="Modification..." subtitle="Chargement de l'annonce publicitaire" />
        <Card><CardContent className="py-12 text-center"><Loader2 className="size-8 mx-auto animate-spin text-muted-foreground" /></CardContent></Card>
      </div>
    )
  }

  if (error || !publicite) {
    return (
      <div className="space-y-6">
        <AdminPageHeader title="Erreur" subtitle={error || "Annonce introuvable"} />
        <Card className="border border-destructive/20 bg-destructive/5">
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <AlertCircle className="size-5 text-destructive" />
              <div>
                <p className="font-medium text-destructive">{error || "Annonce introuvable"}</p>
                <p className="text-sm text-muted-foreground mt-1">L'annonce a peut-être été supprimée ou n'existe pas.</p>
              </div>
            </div>
            <div className="mt-4">
              <Link href="/dashboard/admin/publicite"><Button variant="outline"><ArrowLeft className="size-4 mr-2" /> Retour aux publicités</Button></Link>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Mapper les données existantes vers le formulaire (avec fallback vers anciens champs)
  const isFullBanner = publicite.mode === "full_banner"
  const initialData = {
    title: isFullBanner ? "" : publicite.title,
    description: publicite.description,
    image: publicite.image,
    linkUrl: publicite.linkUrl,
    slot: publicite.slot,
    startAt: publicite.startAt,
    endAt: publicite.endAt,
    duration: publicite.duration,
    priority: publicite.priority,
    mode: publicite.mode,
    // Nouveaux champs - Positionnement titre (fallback vers textAlign pour titleHAlign)
    titleHAlign: publicite.titleHAlign ?? publicite.textAlign ?? "left",
    titleVAlign: publicite.titleVAlign ?? "top",
    titleFontSize: publicite.titleFontSize ?? 28,
    titleColor: publicite.titleColor ?? publicite.textColor ?? "#FFFFFF",
    titleVisible: publicite.titleVisible ?? true,
    // Nouveaux champs - Positionnement description (fallback vers textAlign pour descHAlign)
    descHAlign: publicite.descHAlign ?? publicite.textAlign ?? "left",
    descVAlign: publicite.descVAlign ?? "bottom",
    descFontSize: publicite.descFontSize ?? 18,
    descColor: publicite.descColor ?? publicite.textColor ?? "#FFFFFF",
    descVisible: publicite.descVisible ?? true,
    // Nouveaux champs - Bouton CTA
    ctaText: publicite.ctaText ?? "En savoir plus",
    ctaHAlign: publicite.ctaHAlign ?? "left",
    ctaVAlign: publicite.ctaVAlign ?? "bottom",
    ctaBgColor: publicite.ctaBgColor ?? "#22C55E",
    ctaTextColor: publicite.ctaTextColor ?? "#FFFFFF",
    ctaVisible: publicite.ctaVisible ?? true,
    // Champs globaux
    backgroundOverlay: publicite.backgroundOverlay ?? "rgba(0,0,0,0.35)",
    imageFit: publicite.imageFit ?? "cover",
    // Compatibilité anciens champs
    textAlign: publicite.textAlign ?? "left",
    textColor: publicite.textColor ?? "#FFFFFF",
    titlePosition: publicite.titlePosition ?? "top-left",
    descriptionPosition: publicite.descriptionPosition ?? "bottom-left",
    // Mode full_banner
    campaignName: isFullBanner ? publicite.title : "",
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Modifier l'annonce publicitaire"
        subtitle="Parcours en 5 étapes — aperçu temps réel à droite. Le statut de publication est conservé."
        icon={<span className="size-5">✏️</span>}
        actions={
          <Link href="/dashboard/admin/publicite">
            <Button variant="outline" size="sm">
              <ArrowLeft className="size-4 mr-2" /> Retour aux publicités
            </Button>
          </Link>
        }
      />

      <PubliciteForm
        initialData={initialData}
        onPublish={handlePublish}
        onCancel={handleCancel}
        isEditing={true}
      />
    </div>
  )
}