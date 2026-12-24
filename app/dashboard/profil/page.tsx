"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  User,
  Lock,
  Save,
  AlertCircle,
  CheckCircle2,
  Settings,
  Eye,
  EyeOff,
  Camera,
  RefreshCw,
} from "lucide-react";
import { Spinner, PageLoading, ButtonSpinner } from "@/app/_components/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useSafeSession, useRefreshSession } from "@/lib/auth-session";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { optimizeImageFile } from "@/lib/image-utils";
import {
  ClientRequestError,
  requestJson,
} from "@/lib/client-request";
import { DeleteAccountCard } from "@/app/_components/profile/delete-account-card";

type UserProfile = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  image: string | null;
  role: string;
  lastLoginAt: string | Date | null;
  createdAt: string | Date | null;
  emailVerified: boolean;
};

export default function ProfilPage() {
  const { data: session, isPending: sessionPending } = useSafeSession()
  const refreshSession = useRefreshSession()
  const sessionUser = session?.user;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);
  const [profileAttempt, setProfileAttempt] = useState(0);

  // Informations personnelles
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Mot de passe
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // États
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Avatar
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);

  // Erreurs de validation par champ
  const [firstNameError, setFirstNameError] = useState<string | null>(null);
  const [lastNameError, setLastNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const getUserInitials = () => {
    return profile?.name
      ?.split(" ")
      .map((part) => part.charAt(0).toUpperCase())
      .join("")
      .slice(0, 2) || "U";
  };

  // Récupérer le profil complet (incluant lastLoginAt) depuis l'API
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function loadProfile() {
      setLoadingProfile(true);
      setProfileLoadError(null);

      try {
        const data = await requestJson<{ user: UserProfile }>(
          "/api/user/me",
          {
            headers: { Accept: "application/json" },
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (cancelled || !data.user) return;

        const u = data.user;
        const nameParts = (u.name || "").split(" ");
        setFirstName(nameParts[0] || "");
        setLastName(nameParts.slice(1).join(" ") || "");
        setEmail(u.email);
        setPhone(u.phoneNumber ?? "");
        setProfile(u);
      } catch (error) {
        if (
          cancelled ||
          (error instanceof ClientRequestError && error.kind === "aborted")
        ) {
          return;
        }

        setProfileLoadError(
          error instanceof Error
            ? error.message
            : "Impossible de charger le profil. Réessayez."
        );

        // Les données de session restent visibles pendant l'erreur. Elles ne
        // remplacent jamais l'avertissement et ne masquent pas le retry.
        if (sessionUser) {
          const nameParts = (sessionUser.name || "").split(" ");
          setFirstName(nameParts[0] || "");
          setLastName(nameParts.slice(1).join(" ") || "");
          setEmail(sessionUser.email || "");
          setPhone(sessionUser.phoneNumber ?? "");
          setProfile({
            id: sessionUser.id,
            name: sessionUser.name || "",
            email: sessionUser.email || "",
            phoneNumber: sessionUser.phoneNumber ?? null,
            image: sessionUser.image ?? null,
            role: sessionUser.role || "client",
            lastLoginAt: null,
            createdAt: sessionUser.createdAt ?? null,
            emailVerified: sessionUser.emailVerified ?? false,
          });
        }
      } finally {
        if (!cancelled) setLoadingProfile(false);
      }
    }

    void loadProfile();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [sessionUser, profileAttempt]);

  // ---------- Mise à jour des informations personnelles ----------
  const validateProfile = (): boolean => {
    let valid = true;
    setFirstNameError(null);
    setLastNameError(null);
    setPhoneError(null);

    if (!firstName.trim()) {
      setFirstNameError("Le prénom est requis");
      valid = false;
    }
    if (!lastName.trim()) {
      setLastNameError("Le nom est requis");
      valid = false;
    }
    if (phone.trim() && !/^\+?[0-9\s-]{8,}$/.test(phone.trim())) {
      setPhoneError("Format de téléphone invalide");
      valid = false;
    }

    return valid;
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setProfileMessage(null);

    if (!validateProfile()) {
      setSaving(false);
      setProfileMessage({
        type: "error",
        text: "Impossible de mettre à jour vos informations. Vérifiez votre connexion et les champs renseignés, puis réessayez.",
      });
      return;
    }

    try {
      const fullName = `${firstName.trim()} ${lastName.trim()}`;

      await requestJson<{ ok: boolean }>(
        "/api/user/profile",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: fullName,
            phoneNumber: phone.trim() || null,
          }),
        }
      );

      // Rafraîchir les informations affichées.
      setProfile((prev) =>
        prev
          ? { ...prev, name: fullName, phoneNumber: phone.trim() || null }
          : prev
      );
      setProfileMessage({
        type: "success",
        text: "Vos informations ont été mises à jour avec succès.",
      });
      toast.success("Profil mis à jour");

      // Rafraîchir la session pour refléter immédiatement les modifications
      await refreshSession();
    } catch {
      setProfileMessage({
        type: "error",
        text:
          "Impossible de mettre à jour vos informations. Vérifiez votre connexion et les champs renseignés, puis réessayez.",
      });
      toast.error("Erreur lors de la mise à jour");
    } finally {
      setSaving(false);
    }
  };

  // ---------- Téléversement de l'avatar ----------
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setProfileMessage({
        type: "error",
        text: "Ce fichier n'est pas une image reconnue.",
      });
      return;
    }

    setAvatarUploading(true);
    setProfileMessage(null);

    try {
      const result = await optimizeImageFile(file);
      if (!result.ok) {
        setProfileMessage({ type: "error", text: result.error });
        return;
      }

      setAvatarPreview(result.dataUrl);

      // Envoyer au serveur
      await requestJson<{ ok: boolean; image: string | null }>(
        "/api/user/avatar",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: result.dataUrl }),
        }
      );

      setProfile((prev) => (prev ? { ...prev, image: result.dataUrl } : prev));
      setProfileMessage({
        type: "success",
        text: "Photo de profil mise à jour.",
      });
      toast.success("Avatar mis à jour");

      // Rafraîchir la session pour refléter immédiatement l'avatar mis à jour
      await refreshSession();
    } catch {
      setProfileMessage({
        type: "error",
        text: "Échec du téléversement de la photo. Réessayez.",
      });
    } finally {
      setAvatarUploading(false);
      e.target.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarUploading(true);
    setProfileMessage(null);

    try {
      await requestJson<{ ok: boolean; image: string | null }>(
        "/api/user/avatar",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ remove: true }),
        }
      );

      setAvatarPreview(null);
      setProfile((prev) => (prev ? { ...prev, image: null } : prev));
      setProfileMessage({ type: "success", text: "Photo de profil supprimée." });
      toast.success("Avatar supprimé");

      // Rafraîchir la session pour refléter immédiatement la suppression
      await refreshSession();
    } catch {
      setProfileMessage({
        type: "error",
        text: "Échec de la suppression de la photo. Réessayez.",
      });
    } finally {
      setAvatarUploading(false);
    }
  };

  // ---------- Changement de mot de passe ----------
  const validatePassword = (): boolean => {
    if (!currentPassword) {
      setPasswordMessage({
        type: "error",
        text:
          "Échec du changement de mot de passe. Vérifiez votre mot de passe actuel et assurez-vous que le nouveau mot de passe respecte les conditions de sécurité, puis réessayez.",
      });
      return false;
    }
    if (!newPassword) {
      setPasswordMessage({
        type: "error",
        text:
          "Échec du changement de mot de passe. Vérifiez votre mot de passe actuel et assurez-vous que le nouveau mot de passe respecte les conditions de sécurité, puis réessayez.",
      });
      return false;
    }
    if (newPassword.length < 8) {
      setPasswordMessage({
        type: "error",
        text:
          "Échec du changement de mot de passe. Vérifiez votre mot de passe actuel et assurez-vous que le nouveau mot de passe respecte les conditions de sécurité, puis réessayez.",
      });
      return false;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({
        type: "error",
        text:
          "Échec du changement de mot de passe. Vérifiez votre mot de passe actuel et assurez-vous que le nouveau mot de passe respecte les conditions de sécurité, puis réessayez.",
      });
      return false;
    }
    return true;
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPassword(true);
    setPasswordMessage(null);

    if (!validatePassword()) {
      setChangingPassword(false);
      return;
    }

    try {
      await requestJson<{ ok: boolean }>(
        "/api/user/password",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currentPassword, newPassword }),
        }
      );

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage({
        type: "success",
        text: "Mot de passe changé avec succès !",
      });
      toast.success("Mot de passe changé");
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "Échec du changement de mot de passe. Vérifiez votre mot de passe actuel et assurez-vous que le nouveau mot de passe respecte les conditions de sécurité, puis réessayez.";
      setPasswordMessage({
        type: "error",
        text:
          msg.includes("mot de passe actuel") || msg.includes("incorrect")
            ? msg
            : "Échec du changement de mot de passe. Vérifiez votre mot de passe actuel et assurez-vous que le nouveau mot de passe respecte les conditions de sécurité, puis réessayez.",
      });
      toast.error("Erreur lors du changement");
    } finally {
      setChangingPassword(false);
    }
  };

  if (sessionPending || (loadingProfile && !sessionUser)) {
    return <PageLoading />;
  }

  if (!sessionUser) {
    return (
      <Card className="mx-auto max-w-3xl border border-border shadow-sm rounded-lg">
        <CardContent className="p-6 text-center">
          <AlertCircle className="mx-auto size-8 text-destructive" aria-hidden />
          <h1 className="mt-4 text-lg font-semibold">Session indisponible</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Les informations de votre compte ne peuvent pas être chargées pour le moment.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            onClick={() => setProfileAttempt((value) => value + 1)}
          >
            <RefreshCw className="mr-2 size-4" aria-hidden />
            Réessayer
          </Button>
        </CardContent>
      </Card>
    );
  }

  const userProfile = profile || {
    id: sessionUser.id,
    name: sessionUser.name || "",
    email: sessionUser.email || "",
    phoneNumber: sessionUser.phoneNumber ?? null,
    image: sessionUser.image ?? null,
    role: sessionUser.role || "client",
    lastLoginAt: null,
    createdAt: sessionUser.createdAt ?? null,
    emailVerified: sessionUser.emailVerified ?? false,
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Mon profil</h1>
        <p className="text-muted-foreground">
          Gérez vos informations personnelles et votre sécurité
        </p>
      </div>

      {profileLoadError && (
        <Card className="border border-destructive/30 shadow-sm rounded-lg" role="alert">
          <CardContent className="p-4 bg-destructive/5">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-destructive">{profileLoadError}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Les valeurs de session restent affichées, mais elles peuvent être incomplètes.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={loadingProfile}
              onClick={() => setProfileAttempt((value) => value + 1)}
            >
              {loadingProfile ? (
                <Spinner size="sm" />
              ) : (
                <RefreshCw className="mr-2 size-3" aria-hidden />
              )}
              Réessayer
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Profile info */}
      <Card className="border border-border shadow-sm rounded-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="size-5 text-primary" />
            Informations personnelles
          </CardTitle>
          <CardDescription>
            Vos informations visibles sur votre compte GazPoints
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="firstName">Prénom</Label>
                <Input
                  id="firstName"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  disabled={saving}
                  placeholder="Votre prénom"
                  className={cn(
                    "border-input",
                    firstNameError ? "border-destructive" : ""
                  )}
                />
                {firstNameError && (
                  <p className="text-xs text-destructive">{firstNameError}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lastName">Nom</Label>
                <Input
                  id="lastName"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  disabled={saving}
                  placeholder="Votre nom"
                  className={cn("border-input", lastNameError ? "border-destructive" : "")}
                />
                {lastNameError && (
                  <p className="text-xs text-destructive">{lastNameError}</p>
                )}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="email">Adresse e-mail</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  disabled
                  className="bg-muted cursor-not-allowed"
                />
                <p className="text-xs text-muted-foreground">
                  L&apos;adresse e-mail ne peut pas être modifiée depuis ici.
                </p>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="phone">Numéro de téléphone</Label>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 text-sm font-medium text-muted-foreground rounded-l border border-r-0 border-input bg-muted">
                    +237
                  </span>
                  <Input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 9))}
                    placeholder="XX XX XX XX XX"
                    maxLength={9}
                    disabled={saving}
                    className={cn("pl-0 rounded-r-lg", phoneError ? "border-destructive" : "")}
                  />
                </div>
                {phoneError && (
                  <p className="text-xs text-destructive">{phoneError}</p>
                )}
              </div>

              {/* Avatar upload */}
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="avatar">Photo de profil</Label>
                <div className="flex flex-col items-center gap-4">
                  <label
                    htmlFor="avatar"
                    className="cursor-pointer group"
                    aria-disabled={avatarUploading || saving}
                  >
                    <div className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary shrink-0 overflow-hidden border border-primary/20 relative group-hover:ring-2 group-hover:ring-primary/50 transition-all">
                      {avatarPreview || userProfile.image ? (
                        <Image
                          src={avatarPreview || userProfile.image!}
                          alt="Photo de profil"
                          width={64}
                          height={64}
                          className="size-16 object-cover"
                        />
                      ) : (
                        <span className="text-sm font-semibold">{getUserInitials()}</span>
                      )}
                      {avatarUploading && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                          <Spinner size="sm" />
                        </div>
                      )}
                      <div className="absolute bottom-0 right-0 size-5 flex items-center justify-center rounded-full bg-primary text-primary-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                        <Camera className="size-3" aria-hidden="true" />
                      </div>
                    </div>
                    <div className="space-y-2 text-center mt-2">
                      <p className="text-xs text-muted-foreground">Photo de profil</p>
                      <span className="text-sm text-primary underline underline-offset-4 hover:text-primary-dark">
                        Choisir une image
                      </span>
                    </div>
                  </label>
                  <input
                    id="avatar"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarChange}
                    disabled={avatarUploading || saving}
                    className="hidden"
                  />
                  {(avatarPreview || userProfile.image) && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      disabled={avatarUploading || saving}
                      className="text-xs text-destructive underline underline-offset-4 hover:text-destructive disabled:opacity-50"
                    >
                      Supprimer la photo
                    </button>
                  )}
                </div>
              </div>

              {profileMessage && (
                <div className={cn(
                  "rounded-md p-3 text-sm flex items-center gap-2",
                  profileMessage.type === "success"
                    ? "bg-green-50 text-green-700"
                    : "bg-red-50 text-red-700"
                )} role="alert">
                  {profileMessage.type === "success" ? (
                    <CheckCircle2 className="size-4 shrink-0" />
                  ) : (
                    <AlertCircle className="size-4 shrink-0" />
                  )}
                  {profileMessage.text}
                </div>
              )}

              <Button type="submit" disabled={saving} className="w-full sm:w-auto">
                {saving ? (
                  <>
                    <ButtonSpinner />
                    Enregistrement...
                  </>
                ) : (
                  <>
                    <Save className="size-4 mr-2" />
                    Enregistrer les modifications
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Password change */}
      <Card className="border border-border shadow-sm rounded-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="size-5 text-primary" />
            Changer le mot de passe
          </CardTitle>
          <CardDescription>
            Votre mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="currentPassword">Mot de passe actuel</Label>
              <div className="relative">
                <Input
                  id="currentPassword"
                  type={showCurrentPassword ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={changingPassword}
                  placeholder="Votre mot de passe actuel"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showCurrentPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showCurrentPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="newPassword">Nouveau mot de passe</Label>
              <div className="relative">
                <Input
                  id="newPassword"
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Au moins 8 caractères"
                  disabled={changingPassword}
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showNewPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showNewPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirmer le nouveau mot de passe</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Répétez le nouveau mot de passe"
                  disabled={changingPassword}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showConfirmPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showConfirmPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
            </div>

            {passwordMessage && (
              <div className={cn(
                "rounded-md p-3 text-sm flex items-center gap-2",
                passwordMessage.type === "success"
                  ? "bg-green-50 text-green-700"
                  : "bg-red-50 text-red-700"
              )} role="alert">
                {passwordMessage.type === "success" ? (
                  <CheckCircle2 className="size-4 shrink-0" />
                ) : (
                  <AlertCircle className="size-4 shrink-0" />
                )}
                {passwordMessage.text}
              </div>
            )}

            <Button type="submit" disabled={changingPassword} className="w-full sm:w-auto">
              {changingPassword ? (
                <>
                  <ButtonSpinner />
                  Modification...
                </>
              ) : (
                <>
                  <Lock className="size-4 mr-2" />
                  Changer le mot de passe
                </>
              )}
            </Button>
          </form>

            <div className="mt-4 text-center">
              <Link
                href="/mot-de-passe-demander"
                className="text-sm text-primary hover:underline font-medium"
              >
                Mot de passe oublié ?
              </Link>
            </div>
          </CardContent>
        </Card>

      {/* Account info */}
      <Card className="border border-border shadow-sm rounded-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="size-5 text-primary" />
            Informations du compte
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">Rôle</dt>
              <dd className="font-medium capitalize">
                {userProfile.role || "client"}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">E-mail vérifié</dt>
              <dd className="font-medium flex items-center gap-2">
                <span className="flex size-5 items-center justify-center rounded-full bg-green/10 text-green">
                  <CheckCircle2 className="size-3" />
                </span>
                {userProfile.emailVerified ? "Oui" : "Non"}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Compte créé le</dt>
              <dd className="font-medium">
                {userProfile.createdAt
                  ? new Intl.DateTimeFormat("fr-FR", {
                      timeZone: "Africa/Douala",
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                    }).format(new Date(userProfile.createdAt))
                  : "—"}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm text-muted-foreground">Dernière connexion</dt>
              <dd className="font-medium">
                {formatLastLogin(userProfile.lastLoginAt)}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <DeleteAccountCard email={userProfile.email} userName={userProfile.name} />
    </div>
  );
}

function formatLastLogin(isoString: string | Date | null): string {
  if (!isoString) return "Première connexion";
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Africa/Douala",
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(isoString));
  } catch {
    return isoString instanceof Date ? isoString.toISOString() : isoString;
  }
}
