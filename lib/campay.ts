"use server"

import { validatePaymentCheckoutUrl } from "./payment-checkout"

export interface CampayConfig {
  username: string
  password: string
  environment: "demo" | "production"
}

export interface OptionalCampayConfig {
  username?: string
  password?: string
  environment?: "demo" | "production"
}

export interface CampayTokenResponse {
  token: string
  expires_in: number
  token_type: string
}

export interface CampayPaymentRequest {
  amount: string
  currency: "XAF"
  from: string
  description: string
  external_reference: string
  redirect_url?: string
  success_url?: string
  failed_url?: string
  cancel_url?: string
  metadata?: Record<string, string>
}

export interface CampayPaymentResponse {
  reference: string
  status: "PENDING" | "SUCCESSFUL" | "FAILED" | "CANCELLED"
  amount: string
  currency: string
  payment_url: string
  operator: string | null
  phone_number: string | null
  created_at: string
  updated_at: string
}

export interface CampayPaymentStatusResponse {
  reference: string
  status: "PENDING" | "SUCCESSFUL" | "FAILED" | "CANCELLED"
  amount: string
  currency: string
  operator: string | null
  phone_number: string | null
  external_reference: string
  metadata: Record<string, string> | null
  created_at: string
  updated_at: string
}

export interface CampayWebhookPayload {
  event: "payment.successful" | "payment.failed" | "payment.cancelled"
  data: CampayPaymentStatusResponse
}

function getCampayConfig(optionalConfig?: OptionalCampayConfig): CampayConfig {
  // Priority: 1. Provided credentials, 2. Environment variables
  const username = optionalConfig?.username ?? process.env.CAMPAY_USERNAME
  const password = optionalConfig?.password ?? process.env.CAMPAY_PASSWORD
  const environment = optionalConfig?.environment ?? ((process.env.CAMPAY_ENV as "demo" | "production") || "demo")

  if (!username || !password) {
    throw new Error("Campay credentials not configured. Set CAMPAY_USERNAME and CAMPAY_PASSWORD in environment variables or provide them in the request.")
  }

  return { username, password, environment }
}

function getCampayBaseUrl(environment: "demo" | "production"): string {
  return environment === "production"
    ? "https://api.campay.net"
    : "https://demo.campay.net"
}

async function getCampayToken(optionalConfig?: OptionalCampayConfig): Promise<string> {
  const config = getCampayConfig(optionalConfig)
  const baseUrl = getCampayBaseUrl(config.environment)

  const response = await fetch(`${baseUrl}/api/token/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      username: config.username,
      password: config.password,
    }),
    cache: "no-store",
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(`Campay token request failed: ${error.detail || response.statusText}`)
  }

  const data: CampayTokenResponse = await response.json()
  return data.token
}

export async function createCampayPayment(request: CampayPaymentRequest, optionalConfig?: OptionalCampayConfig): Promise<CampayPaymentResponse> {
  const config = getCampayConfig(optionalConfig)
  const baseUrl = getCampayBaseUrl(config.environment)
  const token = await getCampayToken(optionalConfig)

  const response = await fetch(`${baseUrl}/api/collect/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(request),
    cache: "no-store",
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(`Campay payment creation failed: ${error.detail || response.statusText}`)
  }

  const data: CampayPaymentResponse = await response.json()
  return data
}

export async function getCampayPaymentStatus(reference: string, optionalConfig?: OptionalCampayConfig): Promise<CampayPaymentStatusResponse> {
  const config = getCampayConfig(optionalConfig)
  const baseUrl = getCampayBaseUrl(config.environment)
  const token = await getCampayToken(optionalConfig)

  const response = await fetch(`${baseUrl}/api/transaction/${reference}/`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(`Campay status check failed: ${error.detail || response.statusText}`)
  }

  const data: CampayPaymentStatusResponse = await response.json()
  return data
}

export async function verifyCampayWebhookSignature(
  payload: string,
  signature: string,
  webhookSecret: string
): Promise<boolean> {
  const crypto = require("crypto")
  const expectedSignature = crypto
    .createHmac("sha256", webhookSecret)
    .update(payload)
    .digest("hex")
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))
}

export async function initiateVendorSubscriptionPayment(
  vendorId: string,
  vendorEmail: string,
  vendorName: string,
  vendorPhone: string | null,
  campayUsername?: string,
  campayPassword?: string
): Promise<{ checkoutUrl: string; reference: string }> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
  const reference = `SUB-${vendorId}-${Date.now()}`

  const paymentRequest: CampayPaymentRequest = {
    amount: "5000",
    currency: "XAF",
    from: vendorPhone || vendorEmail,
    description: `Abonnement vendeur GazPoints - ${vendorName}`,
    external_reference: reference,
    redirect_url: `${baseUrl}/paiement/succes?ref=${reference}`,
    success_url: `${baseUrl}/paiement/succes?ref=${reference}`,
    failed_url: `${baseUrl}/paiement/echec?ref=${reference}`,
    cancel_url: `${baseUrl}/paiement/echec?ref=${reference}`,
    metadata: {
      vendor_id: vendorId,
      type: "vendor_subscription",
    },
  }

  const optionalConfig: OptionalCampayConfig = {
    username: campayUsername,
    password: campayPassword,
  }

  const response = await createCampayPayment(paymentRequest, optionalConfig)

  const checkoutUrl = validatePaymentCheckoutUrl(response.payment_url)

  return { checkoutUrl, reference: response.reference }
}