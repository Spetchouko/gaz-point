"use client"

import { useCallback, Suspense, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import { getServerRoleRedirect } from "@/lib/auth-redirect-client"
import { getSafeInternalRedirect } from "@/lib/auth-routing"
import { Button } from "@/components/ui/button"
import { LoaderButton } from "@/app/_components/loader-button"
import { ActionFeedback } from "@/app/_components/action-feedback"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import Link from "next/link"
import { Mail, Lock, Eye, EyeOff, AlertCircle, ArrowLeft, CheckCircle, Shield, Users } from "lucide-react"
import { useTranslation } from "@/lib/i18n"
import { trackEvent } from "@/lib/analytics"
import Image from "next/image"


type Space = "client" | "seller" | "admin"

function validateEmail(email: string): string | null {
  if (!email.trim()) return "L&apos;email est requis."
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) return "Format d&apos;email invalide."
  return null
}

function validatePassword(password: string): string | null {
  if (!password) return "Le mot de passe est requis."
  return null
}

function LoginFormContent() {
  const t = useTranslation()
  const searchParams = useSearchParams()

  const emailParamFromUrl = (searchParams.get("email") ?? "").trim()
  const rawRedirect = searchParams.get("redirect")
  const safeRedirect = getSafeInternalRedirect(rawRedirect)
  const emailVerifiedNotice = emailParamFromUrl
    ? "Votre adresse email est vérifiée. Vous pouvez maintenant vous connecter."
    : ""

  // Determine which space is active from URL parameter or default to "client"
  const urlSpace = (searchParams.get("space") ?? "client") as Space
  const [activeSpace, setActiveSpace] = useState<Space>(urlSpace)

  const passwordRef = useRef<HTMLInputElement>(null)
  const googleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (emailParamFromUrl) {
      passwordRef.current?.focus()
    }
  }, [emailParamFromUrl])

  const [email, setEmail] = useState(emailParamFromUrl)
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [feedback, setFeedback] = useState<{
    state: "idle" | "loading" | "success" | "error"
    msg?: string
  }>({ state: "idle" })

  const handleGoogleLogin = useCallback(() => {
    authClient.signIn.social({
      provider: "google",
      callbackURL: "/api/auth/role-redirect",
    })
  }, [])

  const validateForm = () => {
    const emailError = validateEmail(email)
    const passwordError = validatePassword(password)
    const errors: { email?: string; password?: string } = {}
    if (emailError) errors.email = emailError
    if (passwordError) errors.password = passwordError
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)

    if (!validateForm()) {
      return
    }

    setError("")
    setLoading(true)
    setFeedback({ state: "loading", msg: "Connexion en cours…" })

    try {
      const { error: signInError } = await authClient.signIn.email({
        email: email.trim(),
        password,
      })

      if (signInError) {
        console.log("[AUTH CLIENT] Sign-in error", {
          hasMessage: !!signInError.message,
          message: signInError.message,
          code: (signInError as { code?: string }).code,
          status: (signInError as { status?: number }).status,
        })

        const errorCode = (signInError as { code?: string }).code
        const errorMessage =
          signInError.message ??
          errorCode === "EMAIL_NOT_VERIFIED"
            ? "Veuillez vérifier votre adresse email avant de vous connecter."
            : errorCode === "INVALID_CREDENTIALS"
              ? "Identifiants incorrects."
              : errorCode === "USER_NOT_FOUND"
                ? "Aucun compte trouvé avec cet email."
                : errorCode === "TOO_MANY_REQUESTS"
                  ? "Trop de tentatives. Veuillez patienter avant de réessayer."
                  : errorCode === "SESSION_ERROR" || errorCode === "INTERNAL_SERVER_ERROR"
                    ? "Erreur serveur temporaire. Veuillez réessayer dans quelques instants."
                    : errorCode === "STAFF_REQUIRED"
                      ? "Ce canal est réservé aux administrateurs et collaborateurs."
                      : errorCode
                        ? `Erreur (${errorCode}). Veuillez réessayer.`
                        : "Identifiants incorrects."

        if (
          errorMessage.toLowerCase().includes("email") ||
          errorMessage.toLowerCase().includes("user") ||
          errorMessage.toLowerCase().includes("vérif")
        ) {
          setFieldErrors({ email: errorMessage })
        } else if (
          errorMessage.toLowerCase().includes("password") ||
          errorMessage.toLowerCase().includes("identifiant") ||
          errorMessage.toLowerCase().includes("incorrect")
        ) {
          setFieldErrors({ password: errorMessage })
        } else {
          setError(errorMessage)
        }
        setFeedback({ state: "error", msg: errorMessage })
        setLoading(false)
        return
      }

      const destination = await getServerRoleRedirect(activeSpace === "admin" ? "staff" : "standard")
      trackEvent({ eventType: "signin", path: "/connexion" })
      window.location.assign(safeRedirect ?? destination.redirectTo)
    } catch (caught) {
      const errorMessage =
        caught instanceof Error
          ? caught.message
          : "Une erreur inattendue est survenue. Veuillez réessayer."
      setError(errorMessage)
      setFeedback({ state: "error", msg: errorMessage })
      setLoading(false)
    }
  }

  const handleInputChange = useCallback((field: "email" | "password", value: string) => {
    if (field === "email") setEmail(value)
    if (field === "password") setPassword(value)
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }))
    }
    if (error) setError("")
  }, [fieldErrors, error])

  const handleSpaceChange = useCallback((space: Space) => {
    setActiveSpace(space)
    setEmail("")
    setPassword("")
    setError("")
    setFieldErrors({})
    setSubmitted(false)
    setFeedback({ state: "idle" })
    // Update URL without reload
    const newUrl = new URL(window.location.href)
    newUrl.searchParams.set("space", space)
    window.history.replaceState({}, "", newUrl.toString())
  }, [])

  const isClientOrSeller = activeSpace === "client" || activeSpace === "seller"

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-background to-slate-100/70 dark:from-slate-950 dark:via-background dark:to-slate-900 px-4 py-8 sm:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-md items-center justify-center">
        <Card className="w-full shadow-xl border-border/70 bg-card overflow-hidden">
          {/* Header with Logo, Title, Subtitle */}
          <CardHeader className="text-center pb-2 border-b border-border/50">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
              <Image
                src="/brand/logo.png"
                alt="GazPoints"
                width={28}
                height={28}
                className="h-7 w-7 object-contain"
                style={{ width: "auto", height: "auto" }}
              />
            </div>
            <CardTitle className="text-xl font-bold">{t("login_title")}</CardTitle>
            <p className="text-sm text-foreground/60 mt-1">{t("login_subtitle")}</p>
          </CardHeader>

          {/* Space Selector - Two buttons side by side */}
          <div className="p-4 border-b border-border/50">
            <div className="flex gap-2" role="tablist" aria-label="Sélection de l&apos;espace de connexion">
              {/* Client / Vendeur Button */}
              <Button
                role="tab"
                aria-selected={activeSpace === "client" || activeSpace === "seller"}
                variant={isClientOrSeller ? "default" : "outline"}
                className="flex-1 h-11 rounded-lg text-sm font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                onClick={() => handleSpaceChange("client")}
                disabled={loading}
              >
                <Users className="size-4 mr-2" aria-hidden="true" />
                Client / Vendeur
              </Button>

              {/* Admin Button */}
              <Button
                role="tab"
                aria-selected={activeSpace === "admin"}
                variant={activeSpace === "admin" ? "default" : "outline"}
                className="flex-1 h-11 rounded-lg text-sm font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-info focus:ring-offset-2 bg-navy/5 hover:bg-navy/10 text-navy border-navy/20 hover:border-navy/40"
                onClick={() => handleSpaceChange("admin")}
                disabled={loading}
                style={{
                  backgroundColor: activeSpace === "admin" ? "var(--color-navy)" : "transparent",
                  color: activeSpace === "admin" ? "var(--color-navy-foreground)" : "var(--color-navy)",
                  borderColor: activeSpace === "admin" ? "var(--color-navy)" : "var(--color-navy)/20",
                }}
              >
                <Shield className="size-4 mr-2" aria-hidden="true" />
                Admin
              </Button>
            </div>
          </div>

          <CardContent className="p-4 space-y-3">
            {emailVerifiedNotice && (
              <div
                className="flex items-center gap-2 rounded-md bg-primary/10 p-2 text-sm text-primary"
                role="status"
              >
                <CheckCircle className="size-3 shrink-0" />
                <span>{emailVerifiedNotice}</span>
              </div>
            )}

            {/* Email field */}
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-medium">
                {activeSpace === "admin" ? "Adresse Gmail" : t("login_email")}
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder={activeSpace === "admin" ? "admin@gazpoints.cm" : "votre@email.com"}
                  value={email}
                  onChange={(e) => handleInputChange("email", e.target.value)}
                  onBlur={() => setSubmitted(true)}
                  required
                  className="pl-9 pr-3 h-10 rounded-lg border border-border bg-transparent focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors disabled:bg-gray-100 disabled:cursor-not-allowed"
                  aria-invalid={submitted && !!fieldErrors.email}
                  aria-describedby={submitted && fieldErrors.email ? "email-error" : undefined}
                  disabled={loading}
                />
              </div>
              {submitted && fieldErrors.email && (
                <p id="email-error" className="text-xs text-destructive" role="alert">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {/* Password field */}
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-medium">
                {t("login_password")}
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => handleInputChange("password", e.target.value)}
                  onBlur={() => setSubmitted(true)}
                  required
                  className="pl-9 pr-11 h-10 rounded-lg border border-border bg-transparent focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors disabled:bg-gray-100 disabled:cursor-not-allowed"
                  aria-invalid={submitted && !!fieldErrors.password}
                  aria-describedby={submitted && fieldErrors.password ? "password-error" : undefined}
                  ref={passwordRef}
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                  disabled={loading}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>
              {submitted && fieldErrors.password && (
                <p id="password-error" className="text-xs text-destructive" role="alert">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {/* Error feedback */}
            {error && (
              <div
                className="rounded-md bg-destructive/10 p-2.5 text-sm text-destructive flex items-center gap-1.5"
                role="alert"
              >
                <AlertCircle className="size-3 shrink-0" />
                {error}
              </div>
            )}

            {/* Login Button */}
            <LoaderButton
              type="submit"
              className="w-full h-10 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              loading={loading}
              loadingText={t("loading")}
              disabled={loading}
              onClick={handleSubmit}
            >
              {activeSpace === "admin" ? "Connexion administrateur" : t("login_button")}
            </LoaderButton>
            <div className="mt-1.5 min-h-[1.2em]">
              <ActionFeedback state={feedback.state} loadingText={feedback.msg} errorText={feedback.msg} />
            </div>

            {/* Forgot Password - visible in all spaces */}
            <div className="mt-2 text-center">
              <Link
                href="/mot-de-passe-demander"
                className="text-xs text-primary hover:underline font-medium"
              >
                Mot de passe oublié ?
              </Link>
            </div>

            {/* Client/Vendeur specific: Google login + signup link */}
            {isClientOrSeller && (
              <>
                <div className="mt-3 pt-3 border-t border-border">
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-border" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase tracking-wider">
                      <span className="bg-background px-2 text-muted-foreground">{t("login_or_continue")}</span>
                    </div>
                  </div>

                  <Button
                    ref={googleRef}
                    variant="outline"
                    className="w-full gap-2 h-10 mt-3"
                    disabled={loading}
                    onClick={handleGoogleLogin}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="size-4"
                      aria-hidden="true"
                    >
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    {t("login_google")}
                  </Button>
                </div>

                <p className="mt-3 text-center text-xs text-foreground/60">
                  {t("login_no_account")} {" "}
                  <Link
                    href={`/inscription?space=${activeSpace}`}
                    className="text-primary hover:underline font-medium"
                  >
                    {t("login_create_account")}
                  </Link>
                </p>
              </>
            )}

            {/* Admin specific: Back to home link */}
            {activeSpace === "admin" && (
              <div className="mt-3 pt-3 border-t border-border">
                <Link
                  href="/"
                  className="flex items-center justify-center gap-2 text-xs text-primary hover:underline font-medium"
                >
                  <ArrowLeft className="size-3.5" />
                  Retour à l&apos;accueil
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="animate-pulse rounded-lg bg-muted h-10 w-64" /></div>}>
      <LoginFormContent />
    </Suspense>
  )
}