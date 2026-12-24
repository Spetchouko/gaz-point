"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ArrowLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  isUsableDashboardHistoryEntry,
  pathnameOfFullPath,
  previousDashboardHistoryEntry,
  reconcileDashboardNavStack,
  resolveDashboardBackTarget,
  resolveDashboardBreadcrumb,
  type DashboardBackRole,
} from "@/lib/dashboard-back-navigation"

export type DashboardPageBackNavProps = {
  role: DashboardBackRole
  /** « top » reproduit le bouton haut de la fiche de référence (+ fil d'Ariane). */
  position: "top" | "bottom"
  /** Désactive le prefetch pour le rôle vendeur, comme le reste du shell. */
  linkPrefetch?: boolean
}

const NAV_STACK_PREFIX = "gazpoints:dashboard-nav:"

function readNavStack(role: DashboardBackRole): string[] {
  try {
    const raw = window.sessionStorage.getItem(`${NAV_STACK_PREFIX}${role}`)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string")
      : []
  } catch {
    return []
  }
}

function saveNavStack(role: DashboardBackRole, stack: string[]) {
  try {
    window.sessionStorage.setItem(`${NAV_STACK_PREFIX}${role}`, JSON.stringify(stack))
  } catch {
    // Stockage indisponible (navigation privée…) : le repli est la page
    // parente résolue depuis la route, jamais une destination devinée.
  }
}

/**
 * Détecte des modifications saisies mais non enregistrées dans les
 * formulaires de la page (comparaison aux valeurs initiales des champs).
 * Ne se déclenche que si l'utilisateur a réellement interagi avec un
 * formulaire : jamais sur une page simplement chargée ou préremplie.
 */
function hasUnsavedFormChanges(interacted: boolean): boolean {
  if (!interacted) return false
  const forms = document.querySelectorAll("main form")
  for (const form of forms) {
    const fields = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      "input, textarea, select",
    )
    for (const field of fields) {
      if (field.disabled) continue
      if (field instanceof HTMLSelectElement) {
        const changed = [...field.options].some((option) => option.selected !== option.defaultSelected)
        if (changed) return true
        continue
      }
      const type = field instanceof HTMLInputElement ? field.type : ""
      if (type === "hidden" || type === "submit" || type === "button" || type === "reset") {
        continue
      }
      if (type === "checkbox" || type === "radio") {
        if (field instanceof HTMLInputElement && field.checked !== field.defaultChecked) return true
        continue
      }
      if (field.value !== field.defaultValue) return true
    }
  }
  return false
}

/**
 * Navigation de retour en haut et en bas de chaque page des dashboards,
 * généralisée depuis la fiche « Informations du point de vente » :
 *
 * - bouton haut : `Button variant="outline" size="sm"` avec lien réel vers
 *   la page parente (§ résolution par route et par rôle), précédé du fil
 *   d'Ariane de la page ;
 * - bouton bas : même destination, `variant="ghost"`, en fin de contenu
 *   (adapté aux formulaires, listes et contenus longs) ;
 * - si l'utilisateur a réellement visité une autre page du même dashboard
 *   dans cet onglet, le retour vise cette page précédente telle quelle
 *   (recherche comprise : filtres et pagination des listes sont conservés) ;
 * - en accès direct (ou historique interne inexploitable), le retour vise
 *   toujours la page parente du dashboard — jamais une page de connexion
 *   ou une page externe ;
 * - si des modifications non enregistrées sont détectées dans un
 *   formulaire, la navigation demande confirmation avant de quitter.
 *
 * Sur la racine de l'espace (et sans historique interne), rien n'est
 * rendu : aucun bouton ne peut boucler vers la page courante.
 */
export function DashboardPageBackNav({
  role,
  position,
  linkPrefetch,
}: DashboardPageBackNavProps) {
  const pathname = usePathname() ?? ""
  const router = useRouter()
  const interactedWithFormRef = useRef(false)
  const [historyDestination, setHistoryDestination] = useState<string | null>(null)
  const [trackedPathname, setTrackedPathname] = useState(pathname)

  // Suivi de l'historique interne de l'onglet, ajusté pendant le rendu
  // (pattern React pour les états dérivés d'un changement de route) : la
  // destination précédente est connue dès le premier rendu de la nouvelle
  // page, sans flash ni divergence d'hydratation. En accès direct ou après
  // rechargement, elle reste nulle et le repli est la page parente.
  // La réconciliation est idempotente (même entrée = pile inchangée), donc
  // sûre face aux doubles rendus.
  if (pathname !== trackedPathname) {
    setTrackedPathname(pathname)
    if (typeof window !== "undefined") {
      const currentFullPath = `${pathname}${window.location.search}`
      const stack = reconcileDashboardNavStack(readNavStack(role), currentFullPath)
      saveNavStack(role, stack)
      setHistoryDestination(previousDashboardHistoryEntry(stack, currentFullPath))
    }
  }

  // Réinitialisation du garde-fou de formulaire à chaque changement de page.
  useEffect(() => {
    interactedWithFormRef.current = false
  }, [pathname])

  // Enregistrement de la page d'arrivée initiale dans la pile suivie (une
  // seule fois, sans sortie de rendu) : les transitions suivantes peuvent
  // alors retrouver cette page, recherche comprise.
  const recordedInitialRef = useRef(false)
  useEffect(() => {
    if (recordedInitialRef.current) return
    recordedInitialRef.current = true
    const currentFullPath = `${pathname}${window.location.search}`
    saveNavStack(role, reconcileDashboardNavStack(readNavStack(role), currentFullPath))
  }, [pathname, role])

  useEffect(() => {
    const markInteracted = (event: Event) => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (!target.closest("main form")) return
      if (target instanceof HTMLInputElement && target.type === "search") return
      interactedWithFormRef.current = true
    }
    document.addEventListener("input", markInteracted, true)
    document.addEventListener("change", markInteracted, true)
    return () => {
      document.removeEventListener("input", markInteracted, true)
      document.removeEventListener("change", markInteracted, true)
    }
  }, [])

  const backTarget = useMemo(
    () => resolveDashboardBackTarget(pathname, role),
    [pathname, role],
  )
  const crumbs = useMemo(
    () => (position === "top" ? resolveDashboardBreadcrumb(pathname, role) : []),
    [pathname, position, role],
  )

  const useHistory = isUsableDashboardHistoryEntry(pathname, historyDestination)
  const historyPathname = historyDestination
    ? pathnameOfFullPath(historyDestination)
    : null
  const historyMatchesParent = Boolean(
    useHistory && backTarget && historyPathname === backTarget.href,
  )

  const label = useHistory
    ? historyMatchesParent
      ? position === "top"
        ? backTarget?.topLabel
        : backTarget?.label
      : "Retour à la page précédente"
    : backTarget
      ? position === "top"
        ? backTarget.topLabel
        : backTarget.label
      : null

  const confirmLeave = useCallback((): boolean => {
    if (!hasUnsavedFormChanges(interactedWithFormRef.current)) return true
    return window.confirm(
      "Vous avez modifié cette page sans enregistrer. Quitter sans enregistrer vos modifications ?",
    )
  }, [])

  if (!label) return null

  const controlClasses = "min-h-11 sm:min-h-9"
  const control = useHistory ? (
    <Button
      type="button"
      variant={position === "top" ? "outline" : "ghost"}
      size="sm"
      className={controlClasses}
      onClick={() => {
        if (!confirmLeave()) return
        if (historyDestination) router.push(historyDestination)
      }}
    >
      <ArrowLeft className="size-4 mr-2" aria-hidden />
      {label}
    </Button>
  ) : backTarget ? (
    <Button
      variant={position === "top" ? "outline" : "ghost"}
      size="sm"
      className={controlClasses}
      onClick={(event) => {
        if (!confirmLeave()) event.preventDefault()
      }}
      render={<Link prefetch={linkPrefetch} href={backTarget.href} />}
    >
      <ArrowLeft className="size-4 mr-2" aria-hidden />
      {label}
    </Button>
  ) : null

  if (!control) return null

  if (position === "bottom") {
    return (
      <div className="flex justify-start pt-4 sm:pt-6">
        {control}
      </div>
    )
  }

  return (
    <nav aria-label="Navigation de la page" className="mb-4 sm:mb-6">
      {crumbs.length > 1 && (
        <ol
          aria-label="Fil d'Ariane"
          className="mb-3 flex flex-wrap items-center gap-y-1 text-xs text-muted-foreground"
        >
          {crumbs.map((crumb, index) => {
            const isCurrent = index === crumbs.length - 1
            return (
              <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center">
                {index > 0 && (
                  <ChevronRight className="mx-1 size-3.5 shrink-0" aria-hidden />
                )}
                {crumb.href && !isCurrent ? (
                  <Link
                    prefetch={linkPrefetch}
                    href={crumb.href}
                    className="min-w-0 break-words hover:text-foreground hover:underline"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="min-w-0 break-words font-medium text-foreground">
                    {crumb.label}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {control}
    </nav>
  )
}
