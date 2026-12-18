import { publicVisitor } from './public-visitor.js';
import { search } from './search.js';
import { clientDashboard } from './client-dashboard.js';
import { vendorDashboard } from './vendor-dashboard.js';
import { reservation } from './reservation.js';
import { adminDashboard } from './admin-dashboard.js';
import { authFlow } from './auth-flow.js';

export const scenarios = {
  // Visiteur public — pages publiques, recherche sans authentification
  'public-visitor': publicVisitor,

  // Recherche de disponibilités — endpoint le plus sollicité
  'search': search,

  // Client connecté — dashboard, réservations, profil
  'client-dashboard': clientDashboard,

  // Vendeur connecté — disponibilités, réservations, abonnement
  'vendor-dashboard': vendorDashboard,

  // Création de réservation — opération coûteuse (transaction + notifications)
  'reservation': reservation,

  // Administrateur — dashboard stats, gestion
  'admin-dashboard': adminDashboard,

  // Authentification — inscription, connexion, OTP email
  'auth-flow': authFlow,
};
