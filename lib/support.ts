/**
 * Configuration centralisée du support GazPoints.
 *
 * Le support s'effectue exclusivement par WhatsApp vers le numéro professionnel.
 * Aucun système de messagerie interne, de tickets ou de base de données de
 * conversations n'est implémenté.
 */

// Numéro WhatsApp professionnel au format international (sans le +)
export const WHATSAPP_SUPPORT_NUMBER = "237672072550"; // +237 672 07 25 50

// URL officielle WhatsApp (wa.me)
export const WHATSAPP_SUPPORT_URL = `https://wa.me/${WHATSAPP_SUPPORT_NUMBER}`;

/**
 * Génère le lien WhatsApp avec un message d'introduction prérempli.
 *
 * Le message inclut le rôle de l'utilisateur connecté pour que l'équipe de
 * support puisse identifier immédiatement l'espace concerné.
 *
 * @param role - Rôle de l'utilisateur (client | vendor | admin | collaborateur)
 * @returns URL WhatsApp complète avec message prérempli
 */
/**
 * Rôle réel utilisé dans la première phrase du message WhatsApp.
 * Le fallback (non connecté / rôle inconnu) reste neutre et n'invente pas de rôle.
 */
function roleToWhatsAppLabel(role: string | null | undefined): string {
  switch (role) {
    case "client":
      return "client";
    case "vendor":
      return "vendeur";
    case "admin":
      return "administrateur";
    case "collaborateur":
      return "collaborateur";
    default:
      return "utilisateur";
  }
}

export function buildWhatsAppSupportUrl(role?: string | null): string {
  const roleLabel = roleToWhatsAppLabel(role);

  const text = encodeURIComponent(
    `Bonjour, je suis ${roleLabel} de GazPoints et j'ai besoin d'assistance.\n\nMon espace : ${roleLabel}\n\nMa difficulté : `
  );

  return `${WHATSAPP_SUPPORT_URL}?text=${text}`;
}
