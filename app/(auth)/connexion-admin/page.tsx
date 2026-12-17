"use client"

import { useEffect, Suspense } from "react"
import { useRouter } from "next/navigation"

/**
 * L'ancien point d'entrée "connexion administrateur" est supprimé :
 * il n'existe plus d'espace de connexion séparé par rôle. Toute
 * authentification passe par la page unique /connexion (passerelle
 * Google). Le rôle est lu depuis la base de données côté serveur.
 */
function ConnexionAdminRedirectContent() {
  const router = useRouter()

  useEffect(() => {
    router.replace("/connexion")
  }, [router])

  return null
}

export default function ConnexionAdminRedirect() {
  return (
    <Suspense fallback={null}>
      <ConnexionAdminRedirectContent />
    </Suspense>
  )
}
