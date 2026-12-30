import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: [
        '/',
        '/a-propos',
        '/contact',
        '/services',
        '/devenir-vendeur',
        '/cgu',
        '/cgv',
        '/mentions-legales',
        '/politique-confidentialite',
        '/politique-cookies',
        '/recherche-publique',
        '/points-de-vente/',
        '/points-de-vente/akwa',
        '/points-de-vente/bonamoussadi',
        '/points-de-vente/bonanjo',
        '/points-de-vente/deido',
        '/points-de-vente/bepanda',
      ],
      disallow: [
        '/dashboard/',
        '/api/',
        '/auth/',
        '/_next/',
        '/inscription',
        '/connexion',
        '/inscription/vendeur/configuration',
        '/paiement/',
        '/mot-de-passe/',
        '/validation-email',
        '/disponibilite/',
      ],
    },
    sitemap: 'https://www.gazpoints.com/sitemap.xml',
  }
}
