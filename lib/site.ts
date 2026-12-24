/**
 * URL publique du site - résolue depuis les variables d'environnement.
 * En production, cette variable DOIT être définie sur https://www.gazpoints.com.
 * En développement, elle peut être http://localhost:3000 pour les tests locaux.
 * Si non définie en production, une erreur sera produite plutôt que d'utiliser localhost.
 */
export function getSiteUrl() {
  const url = process.env.NEXT_PUBLIC_SITE_URL

  // En production (NODE_ENV=production), exiger que l'URL soit définie
  if (process.env.NODE_ENV === "production") {
    if (!url) {
      throw new Error(
        "NEXT_PUBLIC_SITE_URL est requis en production. Définissez-la sur https://www.gazpoints.com"
      )
    }
    // Valider que ce n'est pas localhost en production
    const normalized = url.replace(/\/+$/, "")
    if (normalized === "http://localhost:3000" || normalized === "http://127.0.0.1:3000") {
      throw new Error(
        "NEXT_PUBLIC_SITE_URL ne doit pas être localhost en production. " +
        "Définissez-la sur https://www.gazpoints.com"
      )
    }
    return normalized
  }

  // En développement : autoriser localhost pour les tests locaux
  if (url) {
    return url.replace(/\/+$/, "")
  }

  // Développement sans configuration : utiliser localhost mais avertir
  console.warn(
    "[site] NEXT_PUBLIC_SITE_URL non défini en développement, utilisation de http://localhost:3000"
  )
  return "http://localhost:3000"
}

/**
 * URL de production obligatoire (raccourci vers getSiteUrl en production).
 * À utiliser lorsque l'on connaît l'environnement de déploiement.
 */
export const PRODUCTION_SITE_URL = "https://www.gazpoints.com"

/**
 * Obtient l'URL publique du site de manière centralisée.
 * Lance une erreur en production si l'URL est invalide/manquante.
 */
export function resolvePublicURL() {
  const url = getSiteUrl()
  // S'assurer qu'on a bien du HTTPS en production
  if (process.env.NODE_ENV === "production" && !url.startsWith("https://")) {
    console.warn(
      "[site] WARNING: NEXT_PUBLIC_SITE_URL en production ne commence pas par https://. Utilisation de " + PRODUCTION_SITE_URL
    )
    return PRODUCTION_SITE_URL
  }
  return url
}