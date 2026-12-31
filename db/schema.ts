import { defineRelations } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  index,
  integer,
  uniqueIndex,
  jsonb,
  doublePrecision,
} from "drizzle-orm/pg-core";
import type { VendorInventoryEntry } from "@/lib/vendor-types";

export type UserRole = "client" | "vendor" | "admin" | "collaborateur";
export type AvailabilityStatus = "disponible" | "a_confirmer" | "indisponible";
export type AvailabilitySource = "vendeur" | "administration";

export type PointDeVenteBadge = "none" | "evalue" | "recommande" | "excellent";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  phoneNumber: text("phone_number"),
  phoneVerified: boolean("phone_verified").default(false),
  phoneNumberVerified: boolean("phone_number_verified").default(false),
  role: text("role").default("client").notNull(), // 'client' | 'vendor' | 'admin' | 'collaborateur'
  image: text("image"),
  isActive: boolean("is_active").default(true).notNull(),
  // Mot de passe temporaire : true si le collaborateur doit le changer Ã  sa prochaine connexion.
  // Valeur par dÃ©faut false : aucun compte existant n'est impactÃ©.
  mustChangePassword: boolean("must_change_password").default(false).notNull(),
  // Approbation vendeur (cf. drizzle/0011_vendor_approval.sql)
  approvalStatus: text("approval_status").default("none").notNull(), // 'none' | 'pending' | 'approved' | 'rejected'
  approvalRequestedAt: timestamp("approval_requested_at"),
  approvalProcessedAt: timestamp("approval_processed_at"),
  approvalProcessedBy: text("approval_processed_by"), // FK "user"(id) â€” cf. 0011 (rÃ©fÃ©rence non dÃ©clarÃ©e cÃ´tÃ© Drizzle pour Ã©viter la rÃ©cursion de type)
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE */ new Date())
    .notNull(),
  lastLoginAt: timestamp("last_login_at"),
  },
  (table) => [index("user_role_created_at_idx").on(table.role, table.createdAt)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const pointDeVente = pgTable(
  "point_de_vente",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    district: text("district").notNull(),
    address: text("address").notNull(),
    phone: text("phone"),
    // Coordonnées géographiques du point de vente (optionnelles).
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    brands: text("brands").array(),
    formats: text("formats").array(),
    // Services configuration
    deliveryEnabled: boolean("delivery_enabled").default(false).notNull(),
    deliveryFee: integer("delivery_fee").default(0).notNull(), // FCFA
    // Conditions de livraison saisies par le vendeur (migration 0026, facultatif).
    deliveryDescription: text("delivery_description"),
    exchangeEnabled: boolean("exchange_enabled").default(false).notNull(),
    exchangeFee: integer("exchange_fee"), // FCFA, null si non renseignÃ©
    exchangeBrands: text("exchange_brands").array().default([]), // Marques acceptÃ©es pour l'Ã©change
    exchangeFormats: text("exchange_formats").array().default([]), // Grammages acceptÃ©s pour l'Ã©change
    gasSaleEnabled: boolean("gas_sale_enabled").default(false).notNull(),
    gasSaleFee: integer("gas_sale_fee"), // FCFA, null si non renseignÃ©
    gasSaleBrands: text("gas_sale_brands").array().default([]), // Marques vendues (bouteille chargÃ©e)
    gasSaleFormats: text("gas_sale_formats").array().default([]), // Formats vendus (bouteille chargÃ©e)
    // Consigne de bouteilles
    consigneEnabled: boolean("consigne_enabled").default(false).notNull(), // Consigne activÃ©e
    consigneFee: integer("consigne_fee"), // FCFA, frais de consigne
    consigneBrands: text("consigne_brands").array().default([]), // Marques acceptÃ©es en consigne
    consigneFormats: text("consigne_formats").array().default([]), // Formats acceptÃ©s en consigne
    // Rating system
    ratingAverage: integer("rating_average"), // moyenne Ã— 100 (ex: 450 = 4.50)
    ratingCount: integer("rating_count").default(0).notNull(),
    badge: text("badge").default("none").notNull(), // 'none' | 'evalue' | 'recommande' | 'excellent'
    vendorId: text("vendor_id").references(() => user.id, { onDelete: "set null" }),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("point_de_vente_vendor_id_idx").on(table.vendorId),
    index("point_de_vente_is_active_idx").on(table.isActive),
    index("point_de_vente_rating_idx").on(table.ratingAverage),
  ],
);

export const disponibilite = pgTable(
  "disponibilite",
  {
    id: text("id").primaryKey(),
    pointId: text("point_id")
      .notNull()
      .references(() => pointDeVente.id, { onDelete: "cascade" }),
    vendorId: text("vendor_id").references(() => user.id, { onDelete: "set null" }),
    status: text("status").notNull(), // AvailabilityStatus
    note: text("note"),
    quantity: integer("quantity"), // nombre de bouteilles disponibles
    reservedQuantity: integer("reserved_quantity").default(0).notNull(), // bouteilles rÃ©servÃ©es (cf. 0010)
    price: integer("price"), // prix en FCFA (legacy, non utilisÃ© par le dashboard vendeur)
    format: text("format"), // format de bouteille ex: '6 kg', '12,5 kg', '15 kg'
    brand: text("brand"), // marque de la bouteille
    weightKg: text("weight_kg"), // poids en kg ex: '12.5'
    expiresAt: timestamp("expires_at"), // expiration de la disponibilitÃ© (jamais affichÃ©e active aprÃ¨s)
    phone: text("phone"), // tÃ©lÃ©phone du dÃ©positaire pour cette disponibilitÃ©
    reportedBy: text("reported_by").references(() => user.id, { onDelete: "set null" }),
    reportedByName: text("reported_by_name").notNull(),
    source: text("source").notNull(), // AvailabilitySource
    // Services additionnels
    delivery: boolean("delivery").default(false).notNull(), // Livraison Ã  domicile
    exchange: boolean("exchange").default(false).notNull(), // Ã‰change de bouteille (prix Ã  discuter au dÃ©pÃ´t)
    gasSale: boolean("gas_sale").default(false).notNull(), // Vente de bouteille de gaz chargÃ©e (prix Ã  discuter au dÃ©pÃ´t)
    consigne: boolean("consigne").default(false).notNull(), // Consigne de bouteilles
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("disponibilite_point_id_idx").on(table.pointId),
    index("disponibilite_vendor_id_idx").on(table.vendorId),
    index("disponibilite_status_created_idx").on(table.status, table.createdAt),
    index("disponibilite_brand_format_idx").on(table.brand, table.format),
    index("disponibilite_point_id_created_at_idx").on(table.pointId, table.createdAt),
  ]
)

export const brand = pgTable(
  "brand",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(), // libellÃ© affichÃ© (premiÃ¨re saisie conservÃ©e)
    nameKey: text("name_key").notNull(), // clÃ© normalisÃ©e (minuscules + espaces) pour l'unicitÃ©
    status: text("status").notNull().default("active"), // 'active' | 'pending'
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("brand_name_key_idx").on(table.nameKey)]
);

/**
 * Catalogue durable des grammages proposables dans Â« Mes services Â».
 *
 * Ã‰quivalent de `brand` pour les grammages : les valeurs initiales sont
 * seedÃ©es par la migration 0026 et un vendeur peut en ajouter une nouvelle,
 * rÃ©utilisable ensuite par tous les formulaires de services. `nameKey`
 * garantit l'absence de doublon en ignorant casse et espaces.
 */
export const gasFormat = pgTable(
  "gas_format",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(), // libellÃ© affichÃ© (premiÃ¨re saisie conservÃ©e)
    nameKey: text("name_key").notNull(), // clÃ© normalisÃ©e pour l'unicitÃ©
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("gas_format_name_key_idx").on(table.nameKey)]
);

/**
 * Tarifs de services par marque et grammage pour un point de vente.
 *
 * Remplace le systÃ¨me de prix unique (consigneFee, gasSaleFee) par une liste
 * de tarifs configurables individuellement : une combinaison marque + grammage
 * a son propre prix pour chaque type de service (consignation, vente de
 * bouteille complÃ¨te). Un tarif ne peut pas Ãªtre dupliquÃ© pour un mÃªme point
 * de vente, un mÃªme service et une mÃªme marque + grammage.
 */
export const pointDeVenteTarif = pgTable(
  "point_de_vente_tarif",
  {
    id: text("id").primaryKey(),
    pointDeVenteId: text("point_de_vente_id")
      .notNull()
      .references(() => pointDeVente.id, { onDelete: "cascade" }),
    serviceType: text("service_type").notNull(), // 'consigne' | 'gas_sale'
    brand: text("brand").notNull(), // marque de la bouteille
    format: text("format").notNull(), // grammage ex: '6 kg', '12,5 kg'
    // ClÃ©s normalisÃ©es (casse/espaces ignorÃ©s) pour l'unicitÃ© applicative et
    // base, cohÃ©rente avec le formulaire vendeur (migration 0026).
    brandKey: text("brand_key").notNull(),
    formatKey: text("format_key").notNull(),
    price: integer("price").notNull(), // prix en FCFA
    /** VisibilitÃ© cÃ´tÃ© client : false = masquÃ© (jamais supprimÃ©). */
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("point_de_vente_tarif_unique_idx").on(
      table.pointDeVenteId,
      table.serviceType,
      table.brand,
      table.format
    ),
    uniqueIndex("point_de_vente_tarif_key_unique_idx").on(
      table.pointDeVenteId,
      table.serviceType,
      table.brandKey,
      table.formatKey
    ),
    index("point_de_vente_tarif_point_idx").on(table.pointDeVenteId),
    index("point_de_vente_tarif_service_idx").on(table.serviceType),
    index("point_de_vente_tarif_is_active_idx").on(table.isActive),
  ]
);

export const pointDeVenteBouteille = pgTable(
  "point_de_vente_bouteille",
  {
    id: text("id").primaryKey(),
    pointDeVenteId: text("point_de_vente_id")
      .notNull()
      .references(() => pointDeVente.id, { onDelete: "cascade" }),
    brandId: text("brand_id")
      .notNull()
      .references(() => brand.id, { onDelete: "cascade" }),
    format: text("format").notNull(), // ex: '6 kg', '12,5 kg', '15 kg'
    // QuantitÃ© rÃ©elle prÃ©sente dans le dÃ©pÃ´t (inventaire, jamais fictive).
    quantity: integer("quantity").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("point_de_vente_bouteille_unique_idx").on(
      table.pointDeVenteId,
      table.brandId,
      table.format
    ),
    index("point_de_vente_bouteille_point_idx").on(table.pointDeVenteId),
    index("point_de_vente_bouteille_brand_idx").on(table.brandId),
  ]
);

/**
 * Brouillon d'inscription vendeur.
 *
 * Une seule ligne par vendeur (userId unique) : les informations saisies avant
 * la vÃ©rification OTP sont conservÃ©es, puis reprises dans la modale de
 * finalisation. Le point de vente public n'est crÃ©Ã© qu'Ã  la fin du parcours.
 */
export const vendorOnboarding = pgTable(
  "vendor_onboarding",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    pointName: text("point_name").notNull(),
    district: text("district").notNull(),
    address: text("address").notNull(),
    phone: text("phone"),
    brands: text("brands").array().default([]).notNull(),
    inventory: jsonb("inventory")
      .$type<VendorInventoryEntry[]>()
      .default([])
      .notNull(),
    status: text("status").default("draft").notNull(), // 'draft' | 'completed'
    pointDeVenteId: text("point_de_vente_id").references(() => pointDeVente.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("vendor_onboarding_status_idx").on(table.status),
    index("vendor_onboarding_point_id_idx").on(table.pointDeVenteId),
  ]
);

export const recharge = pgTable(
  "recharge",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    pointId: text("point_id").references(() => pointDeVente.id, {
      onDelete: "set null",
    }),
    pointName: text("point_name").notNull(),
    format: text("format").notNull(), // '6 kg' | '12,5 kg' | '15 kg'
    price: integer("price").notNull(), // FCFA
    purchasedAt: timestamp("purchased_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("recharge_user_id_idx").on(table.userId)],
);

export const adminAction = pgTable(
  "admin_action",
  {
    id: text("id").primaryKey(),
    adminId: text("admin_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    targetType: text("target_type"), // 'user' | 'vendor' | 'disponibilite' | 'point'
    targetId: text("target_id"),
    action: text("action"), // 'create' | 'update' | 'delete' | 'toggle' | 'export'
    details: text("details"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("admin_action_admin_id_idx").on(table.adminId),
    index("admin_action_created_at_idx").on(table.createdAt),
  ]
)

export const collaborateurPermission = pgTable(
  "collaborateur_permission",
  {
    id: text("id").primaryKey(),
    collaboratorId: text("collaborator_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    module: text("module").notNull(), // 'utilisateurs' | 'vendeurs' | 'disponibilites' | 'marketing' | 'statistiques'
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("collaborateur_permission_collab_idx").on(table.collaboratorId),
    uniqueIndex("collaborateur_permission_module_idx").on(
      table.collaboratorId,
      table.module
    ),
  ]
)

export const publicite = pgTable(
  "publicite",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    description: text("description"),
    image: text("image"), // image stockÃ©e en data-URL (base64) dans la base
    price: integer("price"), // prix en FCFA
    priceLabel: text("price_label"), // libellÃ© libre du prix
    location: text("location"),
    phone: text("phone"),
    linkUrl: text("link_url"), // destination au clic
    slot: text("slot").notNull().default("home_hero"), // 'home_hero' | 'apropos'
    status: text("status").notNull().default("active"), // 'active' | 'inactive' | 'draft' | 'scheduled' | 'expired' | 'suspended'
    startAt: timestamp("start_at"),
    endAt: timestamp("end_at"),
    duration: integer("duration"), // durÃ©e d'affichage en secondes (5â€“30, dÃ©faut 8)
    priority: integer("priority").default(0), // prioritÃ© de diffusion (plus haut = plus souvent)
    displayOrder: integer("display_order").default(0), // ordre de diffusion manuel
    mode: text("mode").notNull().default("composed"), // 'composed' (image + texte) | 'full_banner' (banniÃ¨re prÃ©-conÃ§ue)
    // Champs pour mode "composed" (publicitÃ© personnalisÃ©e) - Anciens (compatibilitÃ©)
    textAlign: text("text_align").default("left"), // 'left' | 'center' | 'right'
    textColor: text("text_color").default("#FFFFFF"),
    backgroundOverlay: text("background_overlay").default("rgba(0,0,0,0.3)"), // overlay derriÃ¨re le texte
    imageFit: text("image_fit").default("cover"), // 'cover' | 'contain'
    titlePosition: text("title_position").default("top-left"), // 'top-left' | 'top-center' | 'top-right' | 'center-left' | 'center' | 'center-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
    descriptionPosition: text("description_position").default("bottom-left"),
    // Nouveaux champs pour mode "composed" - Positionnement avancÃ©
    titleHAlign: text("title_h_align").default("left"), // 'left' | 'center' | 'right'
    titleVAlign: text("title_v_align").default("top"), // 'top' | 'middle' | 'bottom'
    titleFontSize: integer("title_font_size").default(28),
    titleColor: text("title_color").default("#FFFFFF"),
    titleVisible: boolean("title_visible").default(true),
    descHAlign: text("desc_h_align").default("left"), // 'left' | 'center' | 'right'
    descVAlign: text("desc_v_align").default("bottom"), // 'top' | 'middle' | 'bottom'
    descFontSize: integer("desc_font_size").default(18),
    descColor: text("desc_color").default("#FFFFFF"),
    descVisible: boolean("desc_visible").default(true),
    // Bouton CTA
    ctaText: text("cta_text").default("En savoir plus"),
    ctaHAlign: text("cta_h_align").default("left"), // 'left' | 'center' | 'right'
    ctaVAlign: text("cta_v_align").default("bottom"), // 'top' | 'middle' | 'bottom'
    ctaBgColor: text("cta_bg_color").default("#22C55E"),
    ctaTextColor: text("cta_text_color").default("#FFFFFF"),
    ctaVisible: boolean("cta_visible").default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("publicite_slot_status_idx").on(table.slot, table.status),
    index("publicite_slot_order_idx").on(table.slot, table.displayOrder, table.priority),
    index("publicite_mode_idx").on(table.mode),
  ]
)

export const publiciteEvent = pgTable(
  "publicite_event",
  {
    id: text("id").primaryKey(),
    publiciteId: text("publicite_id")
      .notNull()
      .references(() => adCampaign.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(), // 'impression' | 'click' | 'conversion'
    conversionType: text("conversion_type"), // 'signup' | 'search' | 'reservation'
    slot: text("slot"), // snapshot de l'emplacement au moment de l'Ã©vÃ©nement
    sourceCategory: text("source_category"), // 'direct' | 'search' | 'social' | 'referral' | 'campaign'
    referrerHost: text("referrer_host"), // hÃ´te seul, jamais l'URL complÃ¨te
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    path: text("path"),
    visitorId: text("visitor_id"), // identifiant alÃ©atoire, non personnel
    sessionId: text("session_id"),
    attributionWindowDays: integer("attribution_window_days"),
    consented: boolean("consented").default(false).notNull(),
    eventKey: text("event_key").notNull().unique(), // idempotence des envois
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("publicite_event_publicite_id_idx").on(table.publiciteId),
    index("publicite_event_created_at_idx").on(table.createdAt),
    index("publicite_event_type_created_idx").on(table.eventType, table.createdAt),
    index("publicite_event_conversion_type_idx").on(table.conversionType),
    index("publicite_event_source_category_idx").on(table.sourceCategory),
  ]
)

export const trafficEvent = pgTable(
  "traffic_event",
  {
    id: text("id").primaryKey(),
    eventType: text("event_type").notNull(), // 'pageview' | 'signup' | 'signin' | 'search_performed' | ...
    path: text("path"),
    referrer: text("referrer"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    consented: boolean("consented").default(false).notNull(),
    // Identifiant de session anonyme pour regrouper les Ã©vÃ©nements d'un mÃªme visiteur
    sessionId: text("session_id"),
    // MÃ©tadonnÃ©es strictement nÃ©cessaires (JSON), sans donnÃ©es personnelles sensibles
    metadata: jsonb("metadata"),
    // Device & browser tracking
    userAgent: text("user_agent"),
    screenWidth: integer("screen_width"),
    screenHeight: integer("screen_height"),
    viewportWidth: integer("viewport_width"),
    viewportHeight: integer("viewport_height"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("traffic_event_created_at_idx").on(table.createdAt),
    index("traffic_event_user_agent_idx").on(table.userAgent),
    index("traffic_event_path_type_idx").on(table.path, table.eventType),
    index("traffic_event_user_id_idx").on(table.userId),
    index("traffic_event_created_at_path_idx").on(table.createdAt, table.path),
    index("traffic_event_session_id_idx").on(table.sessionId),
    index("traffic_event_event_type_created_idx").on(table.eventType, table.createdAt),
  ]
)

export const avis = pgTable(
  "avis",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    authorName: text("author_name").notNull(), // snapshot du nom au dÃ©pÃ´t
    authorRole: text("author_role").notNull(), // 'client' | 'vendor' (rÃ´le rÃ©el)
    authorImage: text("author_image"),
    city: text("city"), // ville / quartier (facultatif)
    quote: text("quote").notNull(),
    /** Note de 1 Ã  5. Nullable pour les avis historiques sans note. */
    rating: integer("rating"),
    status: text("status").notNull().default("pending"), // 'pending' | 'approved' | 'rejected' | 'hidden'
    // Pour les Ã©valuations vendeur -> client (type "client")
    reservationId: text("reservation_id").references(() => reservation.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("avis_status_created_idx").on(table.status, table.createdAt),
    index("avis_user_id_idx").on(table.userId),
    index("avis_reservation_id_idx").on(table.reservationId),
    // Unique per vendor per reservation for vendor->client ratings
    uniqueIndex("avis_vendor_reservation_unique_idx").on(table.userId, table.reservationId),
  ]
)

export const reservation = pgTable(
  "reservation",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientName: text("client_name").notNull(),
    clientPhone: text("client_phone"),
    vendorId: text("vendor_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    pointId: text("point_id")
      .notNull()
      .references(() => pointDeVente.id, { onDelete: "cascade" }),
    disponibiliteId: text("disponibilite_id").references(() => disponibilite.id, {
      onDelete: "set null",
    }),
    brand: text("brand").notNull(),
    format: text("format").notNull(),
    quantity: integer("quantity").default(1).notNull(),
    reservationCode: text("reservation_code").notNull().unique(),
    amount: integer("amount").default(500).notNull(), // frais de rÃ©servation plateforme
    depotAmount: integer("depot_amount"), // montant total Ã  payer au dÃ©pÃ´t (gaz + frais rÃ©servation + services)
    reservationFee: integer("reservation_fee").default(500).notNull(), // frais de rÃ©servation (plateforme)
    deliveryFee: integer("delivery_fee"), // frais de livraison Ã  domicile
    gasPrice: integer("gas_price"), // prix du gaz par bouteille
    exchangeFee: integer("exchange_fee"), // frais d'Ã©change
    gasSaleFee: integer("gas_sale_fee"), // frais de vente bouteille
    deliveryMode: text("delivery_mode"), // 'pickup' | 'delivery'
    estimatedPickupDate: timestamp("estimated_pickup_date"), // date estimÃ©e de rÃ©cupÃ©ration
    cancellationDeadline: timestamp("cancellation_deadline"), // date limite d'annulation
    amountType: text("amount_type").default("reservation").notNull(), // 'reservation' | 'consigne' | 'mixed'
    status: text("status").default("pending").notNull(), // 'pending' | 'confirmed' | 'collected' | 'cancelled'
    // Vérification manuelle par le vendeur
    isVerified: boolean("is_verified").default(false).notNull(),
    verifiedAt: timestamp("verified_at"),
    verifiedBy: text("verified_by").references(() => user.id, { onDelete: "set null" }),
    reservedAt: timestamp("reserved_at").defaultNow().notNull(),
    collectedAt: timestamp("collected_at"),
    cancelledAt: timestamp("cancelled_at"),
    expiresAt: timestamp("expires_at"),
    clientHiddenAt: timestamp("client_hidden_at"), // Date à laquelle le client a masqué la réservation de son historique
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("reservation_user_id_idx").on(table.userId),
    index("reservation_vendor_id_idx").on(table.vendorId),
    index("reservation_point_id_idx").on(table.pointId),
    index("reservation_code_idx").on(table.reservationCode),
    index("reservation_status_idx").on(table.status),
    index("reservation_reserved_at_idx").on(table.reservedAt),
    index("reservation_client_hidden_at_idx").on(table.clientHiddenAt),
  ]
)

export const vendorSubscription = pgTable(
  "vendor_subscription",
  {
    id: text("id").primaryKey(),
    vendorId: text("vendor_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status").default("inactive").notNull(), // 'active' | 'inactive' | 'past_due' | 'cancelled'
    currentPeriodStart: timestamp("current_period_start"),
    currentPeriodEnd: timestamp("current_period_end"),
    cancelledAt: timestamp("cancelled_at"),
    lastPaymentAt: timestamp("last_payment_at"),
    lastPaymentReference: text("last_payment_reference"), // GeniusPay reference
    amount: integer("amount").default(5000).notNull(), // FCFA/XAF
    currency: text("currency").default("XAF").notNull(),
    // Origin of activation: 'payment' (paid subscription) | 'promotion' (access granted by admin).
    activationSource: text("activation_source"), // 'payment' | 'promotion' | null
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("vendor_subscription_vendor_id_idx").on(table.vendorId),
    index("vendor_subscription_status_idx").on(table.status),
    index("vendor_subscription_activation_source_idx").on(table.activationSource),
  ]
)

/**
 * Offre promotionnelle globale configurable par l'administrateur.
 *
 * Lorsqu'elle est active, tout nouveau compte vendeur (et, à la demande de
 * l'administrateur, tout vendeur existant) reçoit automatiquement un accès
 * promotionnel sans passer par le paiement de 5 000 FCFA.
 *
 * Les dates sont stockées en UTC (référence temps cohérente). L'affichage
 * côté dashboard s'adapte au fuseau horaire du Cameroun (Africa/Douala).
 */
export const vendorPromoOffer = pgTable(
  "vendor_promo_offer",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(), // libellé de l'offre (ex: "Offre lancement GazPoints")
    isActive: boolean("is_active").default(false).notNull(), // activation/désactivation globale
    startAt: timestamp("start_at").notNull(), // date et heure de début (UTC)
    durationDays: integer("duration_days").default(30).notNull(), // durée de validité en jours
    endAt: timestamp("end_at").notNull(), // date et heure de fin calculée (startAt + durationDays)
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }), // admin à l'origine
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("vendor_promo_offer_is_active_idx").on(table.isActive),
    index("vendor_promo_offer_start_end_idx").on(table.startAt, table.endAt),
  ]
)

export const vendorPromoAccess = pgTable(
  "vendor_promo_access",
  {
    id: text("id").primaryKey(),
    vendorId: text("vendor_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    grantedBy: text("granted_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    revokedBy: text("revoked_by").references(() => user.id, { onDelete: "set null" }),
    status: text("status").default("active").notNull(), // 'active' | 'revoked' | 'expired' | 'suspended'
    periodStart: timestamp("period_start").notNull(),
    periodEnd: timestamp("period_end").notNull(),
    durationDays: integer("duration_days").default(30).notNull(),
    // Origine de l'accès : 'individual' (accordé manuellement à un vendeur précis)
    // ou 'global' (attribué automatiquement via une offre promotionnelle globale).
    source: text("source").default("individual").notNull(), // 'global' | 'individual'
    // Référence vers l'offre globale d'origine quand source = 'global' (traçabilité).
    offerId: text("offer_id").references(() => vendorPromoOffer.id, { onDelete: "set null" }),
    reason: text("reason"), // optional note from admin
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
    revokedAt: timestamp("revoked_at"),
  },
  (table) => [
    index("vendor_promo_access_vendor_id_idx").on(table.vendorId),
    index("vendor_promo_access_status_idx").on(table.status),
    index("vendor_promo_access_period_end_idx").on(table.periodEnd),
    index("vendor_promo_access_source_idx").on(table.source),
    index("vendor_promo_access_offer_id_idx").on(table.offerId),
  ]
)

export const manualSubscriptionRequest = pgTable(
  "manual_subscription_request",
  {
    id: text("id").primaryKey(),
    vendorId: text("vendor_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(), // FCFA - montant de l'abonnement souscrit
    currency: text("currency").default("XAF").notNull(),
    durationDays: integer("duration_days").default(30).notNull(),
    paymentProvider: text("payment_provider").default("manual").notNull(), // 'manual'
    // Infos paiement manuel (bénéficiaire)
    mobileMoneyNumber: text("mobile_money_number").notNull(),
    mobileMoneyOperator: text("mobile_money_operator").notNull(), // 'MTN' | 'ORANGE' - opérateur bénéficiaire
    beneficiaryName: text("beneficiary_name"),
    whatsappNumber: text("whatsapp_number").notNull(),
    // Infos vendeur / paiement
    businessName: text("business_name"), // nom commercial du vendeur
    subscriptionType: text("subscription_type"), // type d'abonnement souscrit
    amountPaid: integer("amount_paid"), // montant réellement payé (FCFA)
    paymentOperator: text("payment_operator"), // opérateur utilisé pour l'envoi (MTN | ORANGE)
    senderPhone: text("sender_phone"), // numéro de la personne qui a envoyé l'argent
    transactionReference: text("transaction_reference"), // référence de transaction Mobile Money
    paymentDateTime: timestamp("payment_date_time"), // date et heure du paiement
    proofOfPaymentUrl: text("proof_of_payment_url"), // URL du justificatif de paiement
    // Suivi WhatsApp
    whatsappRedirectedAt: timestamp("whatsapp_redirected_at"), // redirection vers WhatsApp
    whatsappSendDeclaredAt: timestamp("whatsapp_send_declared_at"), // déclaration d'envoi par le vendeur
    whatsappSendDeclaredBy: text("whatsapp_send_declared_by"), // qui a déclaré (vendorId)
    // Confirmation de réception par l'admin
    adminConfirmedReceiptAt: timestamp("admin_confirmed_receipt_at"),
    adminConfirmedReceiptBy: text("admin_confirmed_receipt_by").references(() => user.id, { onDelete: "set null" }),
    // Demande d'informations complémentaires
    additionalInfoRequestedAt: timestamp("additional_info_requested_at"),
    additionalInfoRequestedBy: text("additional_info_requested_by").references(() => user.id, { onDelete: "set null" }),
    additionalInfoRequestedNote: text("additional_info_requested_note"),
    // Statut
    status: text("status").default("pending").notNull(), // 'pending' | 'approved' | 'rejected' | 'expired'
    submittedAt: timestamp("submitted_at").defaultNow().notNull(),
    reviewedAt: timestamp("reviewed_at"),
    reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
    rejectionReason: text("rejection_reason"),
    // Abonnement crÃ©Ã© aprÃ¨s validation
    subscriptionId: text("subscription_id").references(() => vendorSubscription.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("manual_subscription_request_vendor_id_idx").on(table.vendorId),
    index("manual_subscription_request_status_idx").on(table.status),
    index("manual_subscription_request_created_idx").on(table.createdAt),
  ]
)

/**
 * Journal d'audit des événements sur une demande d'abonnement manuel.
 * Chaque événement (redirection WhatsApp, déclaration d'envoi, décision admin)
 * est enregistré séparément pour garantir la traçabilité complète.
 */
export const manualSubscriptionEvent = pgTable(
  "manual_subscription_event",
  {
    id: text("id").primaryKey(),
    requestId: text("request_id")
      .notNull()
      .references(() => manualSubscriptionRequest.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(), // 'whatsapp_redirect' | 'whatsapp_send_declared' | 'admin_approve' | 'admin_reject' | 'admin_confirm_receipt' | 'admin_request_info'
    actorId: text("actor_id"), // id de l'utilisateur à l'origine de l'événement
    actorName: text("actor_name"), // nom de l'acteur
    actorRole: text("actor_role"), // role de l'acteur (vendor | admin | collaborateur)
    details: jsonb("details"), // détails supplémentaires de l'événement
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("manual_subscription_event_request_id_idx").on(table.requestId),
    index("manual_subscription_event_type_idx").on(table.eventType),
    index("manual_subscription_event_created_idx").on(table.createdAt),
  ]
)

export const pointDeVenteRating = pgTable(
  "point_de_vente_rating",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    pointId: text("point_id")
      .notNull()
      .references(() => pointDeVente.id, { onDelete: "cascade" }),
    reservationId: text("reservation_id")
      .notNull()
      .references(() => reservation.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(), // 1 to 5
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("rating_user_id_idx").on(table.userId),
    index("rating_point_id_idx").on(table.pointId),
    index("rating_reservation_id_idx").on(table.reservationId),
    // Unique per user per reservation (not per point de vente)
    uniqueIndex("rating_user_reservation_unique_idx").on(table.userId, table.reservationId),
  ],
)

export const notification = pgTable("notification", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // 'reservation' | 'availability' | 'system' | 'promo' | 'admin'
  title: text("title").notNull(),
  message: text("message").notNull(),
  link: text("link"), // optionnel : URL de destination au clic
  read: boolean("read").default(false).notNull(),
  archived: boolean("archived").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE */ new Date())
    .notNull(),
}, (table) => [
  index("notification_user_id_idx").on(table.userId),
  index("notification_read_idx").on(table.read),
  index("notification_archived_idx").on(table.archived),
  index("notification_user_created_idx").on(table.userId, table.createdAt),
]);

export const userOnboardingProgress = pgTable("user_onboarding_progress", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  path: text("path").notNull(), // 'public' | 'client' | 'vendor' | 'admin'
  currentStep: integer("current_step").default(0).notNull(),
  completedSteps: jsonb("completed_steps")
    .$type<string[]>()
    .default([])
    .notNull(),
  status: text("status").default("in_progress").notNull(), // 'in_progress' | 'completed' | 'dismissed'
  lastStepAt: timestamp("last_step_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE */ new Date())
    .notNull(),
}, (table) => [
  index("user_onboarding_progress_user_id_idx").on(table.userId),
  index("user_onboarding_progress_path_idx").on(table.path),
  uniqueIndex("user_onboarding_progress_user_path_unique_idx").on(table.userId, table.path),
]);

export const userPreference = pgTable("user_preference", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  notifyReservations: boolean("notify_reservations").default(true).notNull(),
  notifyAvailability: boolean("notify_availability").default(true).notNull(),
  notifySystem: boolean("notify_system").default(true).notNull(),
  notifyMarketing: boolean("notify_marketing").default(false).notNull(),
  themePreference: text("theme_preference").default("system").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const paymentTransaction = pgTable(
  "payment_transaction",
  {
    id: text("id").primaryKey(),
    vendorId: text("vendor_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    geniuspayReference: text("geniuspay_reference").notNull().unique(), // MTX-XXXXXXXXXX
    geniuspayId: integer("geniuspay_id"), // internal GeniusPay ID
    amount: integer("amount").notNull(), // XAF
    currency: text("currency").default("XAF").notNull(),
    fees: integer("fees"),
    netAmount: integer("net_amount"),
    status: text("status").notNull(), // 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired' | 'refunded'
    paymentMethod: text("payment_method"), // 'wave' | 'pawapay' | 'orange_money' | 'mtn_money' | 'card' | etc.
    paymentProvider: text("payment_provider"),
    customerName: text("customer_name"),
    customerEmail: text("customer_email"),
    customerPhone: text("customer_phone"),
    checkoutUrl: text("checkout_url"),
    successUrl: text("success_url"),
    errorUrl: text("error_url"),
    metadata: text("metadata"), // JSON string
    environment: text("environment").notNull(), // 'sandbox' | 'live'
    initiatedAt: timestamp("initiated_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
    webhookReceivedAt: timestamp("webhook_received_at"),
    webhookVerified: boolean("webhook_verified").default(false).notNull(),
    // Suppression logique côté vendeur : masquer un paiement de son historique personnel
    // sans supprimer physiquement la preuve de transaction. Null = visible.
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("payment_transaction_vendor_id_idx").on(table.vendorId),
    index("payment_transaction_geniuspay_reference_idx").on(table.geniuspayReference),
    index("payment_transaction_status_idx").on(table.status),
    index("payment_transaction_created_at_idx").on(table.createdAt),
    index("payment_transaction_deleted_at_idx").on(table.deletedAt),
  ]
)

export const relations = defineRelations(
  { user, session, account, verification, pointDeVente, disponibilite, recharge, adminAction, collaborateurPermission, publicite, publiciteEvent, trafficEvent, brand, gasFormat, avis, reservation, vendorSubscription, paymentTransaction, pointDeVenteBouteille, pointDeVenteTarif, vendorOnboarding, notification, vendorPromoAccess, vendorPromoOffer, pointDeVenteRating, manualSubscriptionRequest, manualSubscriptionEvent, userOnboardingProgress },
  (r) => ({
    user: {
      sessions: r.many.session(),
      accounts: r.many.account(),
      onboardingProgress: r.many.userOnboardingProgress({
        from: r.user.id,
        to: r.userOnboardingProgress.userId,
      }),
      recharges: r.many.recharge(),
      adminActions: r.many.adminAction(),
      avis: r.many.avis(),
      vendorSubscription: r.one.vendorSubscription({
        from: r.user.id,
        to: r.vendorSubscription.vendorId,
      }),
      paymentTransactions: r.many.paymentTransaction(),
      notifications: r.many.notification({
        from: r.user.id,
        to: r.notification.userId,
      }),
      vendorOnboarding: r.one.vendorOnboarding({
        from: r.user.id,
        to: r.vendorOnboarding.userId,
      }),
      promoAccess: r.many.vendorPromoAccess({
        from: r.user.id,
        to: r.vendorPromoAccess.vendorId,
      }),
      manualSubscriptionRequests: r.many.manualSubscriptionRequest({
        from: r.user.id,
        to: r.manualSubscriptionRequest.vendorId,
      }),
      pointDeVenteRatings: r.many.pointDeVenteRating({
        from: r.user.id,
        to: r.pointDeVenteRating.userId,
      }),
    },
    session: {
      user: r.one.user({
        from: r.session.userId,
        to: r.user.id,
      }),
    },
    account: {
      user: r.one.user({
        from: r.account.userId,
        to: r.user.id,
      }),
    },
    pointDeVente: {
      vendor: r.one.user({
        from: r.pointDeVente.vendorId,
        to: r.user.id,
      }),
      disponibilites: r.many.disponibilite(),
      recharges: r.many.recharge(),
      bouteilles: r.many.pointDeVenteBouteille(),
      tarifs: r.many.pointDeVenteTarif({
        from: r.pointDeVente.id,
        to: r.pointDeVenteTarif.pointDeVenteId,
      }),
      ratings: r.many.pointDeVenteRating({
        from: r.pointDeVente.id,
        to: r.pointDeVenteRating.pointId,
      }),
    },
    pointDeVenteBouteille: {
      point: r.one.pointDeVente({
        from: r.pointDeVenteBouteille.pointDeVenteId,
        to: r.pointDeVente.id,
      }),
      brand: r.one.brand({
        from: r.pointDeVenteBouteille.brandId,
        to: r.brand.id,
      }),
    },
    pointDeVenteTarif: {
      point: r.one.pointDeVente({
        from: r.pointDeVenteTarif.pointDeVenteId,
        to: r.pointDeVente.id,
      }),
    },
    vendorOnboarding: {
      user: r.one.user({
        from: r.vendorOnboarding.userId,
        to: r.user.id,
      }),
      pointDeVente: r.one.pointDeVente({
        from: r.vendorOnboarding.pointDeVenteId,
        to: r.pointDeVente.id,
      }),
    },
    disponibilite: {
      point: r.one.pointDeVente({
        from: r.disponibilite.pointId,
        to: r.pointDeVente.id,
      }),
      vendor: r.one.user({
        from: r.disponibilite.vendorId,
        to: r.user.id,
      }),
      reporter: r.one.user({
        from: r.disponibilite.reportedBy,
        to: r.user.id,
      }),
    },
    recharge: {
      user: r.one.user({
        from: r.recharge.userId,
        to: r.user.id,
      }),
      point: r.one.pointDeVente({
        from: r.recharge.pointId,
        to: r.pointDeVente.id,
      }),
    },
    adminAction: {
      admin: r.one.user({
        from: r.adminAction.adminId,
        to: r.user.id,
      }),
    },
    collaborateurPermission: {
      collaborator: r.one.user({
        from: r.collaborateurPermission.collaboratorId,
        to: r.user.id,
      }),
    },
    trafficEvent: {
      user: r.one.user({
        from: r.trafficEvent.userId,
        to: r.user.id,
      }),
    },
    avis: {
      author: r.one.user({
        from: r.avis.userId,
        to: r.user.id,
      }),
    },
    reservation: {
      user: r.one.user({
        from: r.reservation.userId,
        to: r.user.id,
      }),
      vendor: r.one.user({
        from: r.reservation.vendorId,
        to: r.user.id,
      }),
      point: r.one.pointDeVente({
        from: r.reservation.pointId,
        to: r.pointDeVente.id,
      }),
      disponibilite: r.one.disponibilite({
        from: r.reservation.disponibiliteId,
        to: r.disponibilite.id,
      }),
    },
    vendorSubscription: {
      vendor: r.one.user({
        from: r.vendorSubscription.vendorId,
        to: r.user.id,
      }),
    },
    vendorPromoAccess: {
      vendor: r.one.user({
        from: r.vendorPromoAccess.vendorId,
        to: r.user.id,
      }),
      grantedByAdmin: r.one.user({
        from: r.vendorPromoAccess.grantedBy,
        to: r.user.id,
      }),
      revokedByAdmin: r.one.user({
        from: r.vendorPromoAccess.revokedBy,
        to: r.user.id,
      }),
      offer: r.one.vendorPromoOffer({
        from: r.vendorPromoAccess.offerId,
        to: r.vendorPromoOffer.id,
      }),
    },
    vendorPromoOffer: {
      creator: r.one.user({
        from: r.vendorPromoOffer.createdBy,
        to: r.user.id,
      }),
      promos: r.many.vendorPromoAccess({
        from: r.vendorPromoOffer.id,
        to: r.vendorPromoAccess.offerId,
      }),
    },
    paymentTransaction: {
      vendor: r.one.user({
        from: r.paymentTransaction.vendorId,
        to: r.user.id,
      }),
    },
    notification: {
      user: r.one.user({
        from: r.notification.userId,
        to: r.user.id,
      }),
    },
    pointDeVenteRating: {
      user: r.one.user({
        from: r.pointDeVenteRating.userId,
        to: r.user.id,
      }),
      point: r.one.pointDeVente({
        from: r.pointDeVenteRating.pointId,
        to: r.pointDeVente.id,
      }),
      reservation: r.one.reservation({
        from: r.pointDeVenteRating.reservationId,
        to: r.reservation.id,
      }),
    },
    manualSubscriptionRequest: {
      vendor: r.one.user({
        from: r.manualSubscriptionRequest.vendorId,
        to: r.user.id,
      }),
      reviewedByAdmin: r.one.user({
        from: r.manualSubscriptionRequest.reviewedBy,
        to: r.user.id,
      }),
      subscription: r.one.vendorSubscription({
        from: r.manualSubscriptionRequest.subscriptionId,
        to: r.vendorSubscription.id,
      }),
      events: r.many.manualSubscriptionEvent({
        from: r.manualSubscriptionRequest.id,
        to: r.manualSubscriptionEvent.requestId,
      }),
    },
    manualSubscriptionEvent: {
      request: r.one.manualSubscriptionRequest({
        from: r.manualSubscriptionEvent.requestId,
        to: r.manualSubscriptionRequest.id,
      }),
      actor: r.one.user({
        from: r.manualSubscriptionEvent.actorId,
        to: r.user.id,
      }),
    },
  })
)

// === NOUVEAUX TABLES PUBLICITAIRES ===

/**
 * Registre centralisé des emplacements publicitaires.
 * Identifiants uniques et stables, utilisés par admin, API et frontend.
 * Un slot vide ne produit aucun élément HTML visible, aucune hauteur réservée.
 */
export const adSlot = pgTable(
  "ad_slot",
  {
    id: text("id").primaryKey(),
    label: text("label").notNull(),
    description: text("description"),
    formatConfig: jsonb("format_config").$type<AdSlotFormatConfig>(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("ad_slot_id_idx").on(table.id),
  ]
)

export type AdSlot = {
  id: string
  label: string
  description: string | null
  formatConfig: AdSlotFormatConfig
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export interface AdSlotFormatConfig {
  presentation: "banner" | "card" | "asymmetric-grid"
  ratio?: "5:1" | "4:3" | "16:9"
  columns?: number
  showTitle?: boolean
  showDescription?: boolean
  showCTA?: boolean
  animation?: "carousel" | "none" | "marquee"
  lazyLoad?: boolean
}

/**
 * Campagnes publicitaires — interface simplifiée pour l'administration.
 * Plus de champs texte/configuration complexe ; seule l'image importée,
 * les emplacements ciblés, l'URL de redirection et la période de diffusion.
 */
export const adCampaign = pgTable(
  "ad_campaign",
  {
    id: text("id").primaryKey(),
    // Nom interne facultatif (jamais requis ni affiché côté public).
    title: text("title"),
    image: text("image"), // URL ou chemin du visuel (image ou vidéo)
    mediaType: text("media_type").notNull().default("image"), // image | video
    linkUrl: text("link_url"), // destination au clic (http/https uniquement)
    slotIds: text("slot_ids").array().default([]), // IDs des slots ciblés
    startAt: timestamp("start_at"), // date/heure début diffusion
    endAt: timestamp("end_at"), // date/heure fin diffusion
    status: text("status").notNull().default("draft"), // draft | scheduled | active | suspended | expired
    mode: text("mode").notNull().default("full_banner"), // full_banner | composed (compatibilité)
    priority: integer("priority").default(0), // priorité de diffusion (plus haut = plus souvent)
    displayOrder: integer("display_order").default(0), // ordre manuel dans le carousel
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE */ new Date())
      .notNull(),
  },
  (table) => [
    index("ad_campaign_status_idx").on(table.status),
    index("ad_campaign_slot_ids").on(table.slotIds),
    index("ad_campaign_mode_idx").on(table.mode),
  ]
)

export type AdCampaign = {
  id: string
  title: string | null
  image: string | null
  mediaType: AdMediaType
  linkUrl: string | null
  slotIds: string[]
  startAt: Date | null
  endAt: Date | null
  status: AdCampaignStatus
  mode: AdCampaignMode
  priority: number
  displayOrder: number
  createdAt: Date
  updatedAt: Date
}

export type AdCampaignStatus = "draft" | "scheduled" | "active" | "suspended" | "expired"
export type AdCampaignMode = "full_banner" | "composed"
export type AdMediaType = "image" | "video"

/**
 * Table de liaison campagne ↔emplacements (beaucoup contre beaucoup).
 * Une campagne peut être diffusée sur plusieurs slots.
 * Un slot peut contenir plusieurs campagnes.
 */
export const adCampaignSlot = pgTable(
  "ad_campaign_slot",
  {
    campaignId: text("campaign_id")
      .notNull()
      .references(() => adCampaign.id, { onDelete: "cascade" }),
    slotId: text("slot_id")
      .notNull()
      .references(() => adSlot.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("ad_campaign_slot_campaign_idx").on(table.campaignId),
    index("ad_campaign_slot_slot_idx").on(table.slotId),
    index("ad_campaign_slot_unique_idx").on(table.campaignId, table.slotId),
  ]
)

export type AdCampaignSlot = {
  campaignId: string
  slotId: string
  createdAt: Date
}

// Fin des nouvelles tables publicitaires.



