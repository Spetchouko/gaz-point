import ReservationsPage from "@/app/dashboard/reservations/page";

/**
 * Dashboard client : Mes réservations.
 *
 * La page précédente ne contenait qu'un loading.tsx sans page.tsx,
 * ce qui provoquait un chargement infini. Cette page importe le
 * composant existant de /dashboard/reservations (même logique,
 * même API /api/reservation/my, mêmes fonctionnalités de création,
 * modification, suppression, annulation, consultation et notation).
 *
 * Pattern Statistiques : page Server Component qui rend immédiatement
 * la structure, puis le composant client fetch ses données après hydratation.
 */
export default function ClientReservationsPage() {
  return <ReservationsPage />;
}
