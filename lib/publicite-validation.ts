import { z } from "zod"
import {
  AD_CAMPAIGN_STATUSES,
  AD_MEDIA_TYPES,
  AD_SLOT_IDS,
  inferMediaType,
  validateMediaValue,
  validatePubliciteUrl,
  type AdMediaType,
} from "@/lib/publicite-config"

const dateString = z
  .string()
  .nullable()
  .optional()
  .refine(
    (value) =>
      value == null ||
      value === "" ||
      Number.isFinite(new Date(value).getTime()),
    { message: "Date invalide" }
  )

const urlString = z
  .string()
  .nullable()
  .optional()
  .refine((value) => validatePubliciteUrl(value) === null, {
    message: "URL invalide — seuls http:// et https:// publics sont autorisés",
  })

const nullableMediaType = z.enum(AD_MEDIA_TYPES).nullable().optional()

const slotIdsSchema = z
  .array(z.enum(AD_SLOT_IDS))
  .min(1, { message: "Au moins un emplacement doit être sélectionné" })
  .transform((slots) => Array.from(new Set(slots)))

function checkDates(
  startAt: string | null | undefined,
  endAt: string | null | undefined,
  ctx: z.RefinementCtx
) {
  if (startAt && endAt) {
    const start = new Date(startAt).getTime()
    const end = new Date(endAt).getTime()
    if (Number.isFinite(start) && Number.isFinite(end) && end <= start) {
      ctx.addIssue({
        code: "custom",
        path: ["endAt"],
        message: "La date de fin doit être postérieure à la date de début",
      })
    }
  }
}

export const campaignCreateSchema = z
  .object({
    image: z.string().min(1, { message: "Un visuel est requis" }),
    mediaType: nullableMediaType,
    slotIds: slotIdsSchema,
    linkUrl: urlString,
    startAt: dateString,
    endAt: dateString,
  })
  .superRefine((data, ctx) => {
    const effectiveType: AdMediaType =
      data.mediaType ?? inferMediaType(data.image)
    const mediaError = validateMediaValue(data.image, effectiveType)
    if (mediaError) {
      ctx.addIssue({ code: "custom", path: ["image"], message: mediaError })
    }
    checkDates(data.startAt, data.endAt, ctx)
  })

export const campaignUpdateSchema = z
  .object({
    image: z.string().min(1, { message: "Un visuel est requis" }).optional(),
    mediaType: nullableMediaType,
    slotIds: slotIdsSchema.optional(),
    linkUrl: urlString,
    startAt: dateString,
    endAt: dateString,
    action: z.enum(["suspend", "reactivate"]).optional(),
  })
  .superRefine((data, ctx) => {
    const hasField = Object.entries(data).some(
      ([key, value]) => key !== "action" && value !== undefined
    )
    if (!hasField && !data.action) {
      ctx.addIssue({ code: "custom", message: "Aucune modification fournie" })
    }
    if (data.image !== undefined) {
      const effectiveType: AdMediaType =
        data.mediaType ?? inferMediaType(data.image)
      const mediaError = validateMediaValue(data.image, effectiveType)
      if (mediaError) {
        ctx.addIssue({ code: "custom", path: ["image"], message: mediaError })
      }
    }
    checkDates(data.startAt, data.endAt, ctx)
  })

export type CampaignCreateInput = z.infer<typeof campaignCreateSchema>
export type CampaignUpdateInput = z.infer<typeof campaignUpdateSchema>

/** Convertit une valeur date optionnelle en Date | null | undefined. */
export function toOptionalDate(
  value: string | null | undefined
): Date | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value.trim() === "") return null
  return new Date(value)
}

/** Convertit une URL optionnelle en chaîne nettoyée | null | undefined. */
export function toOptionalUrl(
  value: string | null | undefined
): string | null | undefined {
  if (value === undefined) return undefined
  const trimmed = value?.trim() ?? ""
  return trimmed === "" ? null : trimmed
}

export { AD_CAMPAIGN_STATUSES }
