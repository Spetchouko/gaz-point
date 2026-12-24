/**
 * Analyse SEO technique des pages du site.
 *
 * Les informations sont **extraites du code source** des fichiers `page.tsx`
 * (métadonnées Next.js). Ce ne sont pas des données Google : elles servent à
 * auditer la qualité éditoriale des métadonnées réellement définies.
 *
 * Aucune page n'est exécutée, aucune requête réseau n'est faite : il s'agit
 * d'une analyse statique, donc sans risque et sans coût.
 */

import { promises as fs } from "fs"
import path from "path"

export type SeoPage = {
  route: string
  file: string
  group: "public" | "app"
  title: string | null
  description: string | null
  canonical: string | null
  robots: string | null
  titleLength: number
  descriptionLength: number
  hasTitle: boolean
  hasDescription: boolean
  titleTooLong: boolean
  titleTooShort: boolean
  descriptionTooLong: boolean
  descriptionTooShort: boolean
  indexable: boolean
  dynamic: boolean
  issues: string[]
}

export type SeoDuplicate = {
  value: string
  routes: string[]
}

export type SeoAudit = {
  generatedAt: string
  pages: SeoPage[]
  summary: {
    total: number
    complete: number
    missingTitle: number
    missingDescription: number
    duplicateTitles: number
    duplicateDescriptions: number
    tooLongTitles: number
    tooShortTitles: number
    tooLongDescriptions: number
    tooShortDescriptions: number
    indexable: number
    nonIndexable: number
    dynamicRoutes: number
  }
  duplicates: {
    titles: SeoDuplicate[]
    descriptions: SeoDuplicate[]
  }
  base: {
    titleTemplate: string | null
    defaultTitle: string | null
    defaultDescription: string | null
    siteUrl: string
  }
}

const TITLE_MIN = 15
const TITLE_MAX = 60
const DESCRIPTION_MIN = 70
const DESCRIPTION_MAX = 160

const FALLBACK_SITE_URL = "https://www.gazpoints.com"

function extractString(source: string, key: string): string | null {
  // title: "…" | title: '…' | title: `…`
  const pattern = new RegExp(`${key}\\s*:\\s*([\`'"])((?:\\\\.|(?!\\1).)*)\\1`, "s")
  const match = source.match(pattern)
  if (!match) return null
  const raw = match[2]
    .replace(/\\n/g, " ")
    .replace(/\\"/g, '"')
    .replace(/\\'/g, "'")
    .replace(/\s+/g, " ")
    .trim()
  return raw.length > 0 ? raw : null
}

function extractMetadataBlock(source: string): string | null {
  const start = source.indexOf("export const metadata")
  if (start === -1) return null
  const braceStart = source.indexOf("{", start)
  if (braceStart === -1) return null

  let depth = 0
  let inString: string | null = null
  for (let index = braceStart; index < source.length; index += 1) {
    const char = source[index]
    const previous = source[index - 1]

    if (inString) {
      if (char === inString && previous !== "\\") inString = null
      continue
    }
    if (char === '"' || char === "'" || char === "`") {
      inString = char
      continue
    }
    if (char === "{") depth += 1
    else if (char === "}") {
      depth -= 1
      if (depth === 0) return source.slice(braceStart, index + 1)
    }
  }
  return source.slice(braceStart)
}

function extractTitle(block: string): { title: string | null; template: string | null } {
  // Cas 1 : title: "…"
  const direct = extractString(block, "title")
  if (direct) return { title: direct, template: null }

  // Cas 2 : title: { absolute: "…", template: "…", default: "…" }
  const nestedMatch = block.match(/title\s*:\s*\{([\s\S]*?)\}/)
  if (!nestedMatch) return { title: null, template: null }
  const nested = nestedMatch[1]
  const absolute = extractString(nested, "absolute")
  const template = extractString(nested, "template")
  const fallback = extractString(nested, "default")
  return { title: absolute ?? fallback, template }
}

function extractCanonical(block: string): string | null {
  const alternate = block.match(/alternates\s*:\s*\{([\s\S]*?)\}/)
  if (alternate) {
    const canonical = extractString(alternate[1], "canonical")
    if (canonical) return canonical
  }
  return null
}

function extractRobots(block: string): string | null {
  const robotsMatch = block.match(/robots\s*:\s*\{([\s\S]*?)\}/)
  if (!robotsMatch) return null
  const robots = robotsMatch[1]
  const index = robots.match(/index\s*:\s*(true|false)/)
  const follow = robots.match(/follow\s*:\s*(true|false)/)
  if (!index && !follow) return null
  return [index ? `index=${index[1]}` : null, follow ? `follow=${follow[1]}` : null]
    .filter(Boolean)
    .join(", ")
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

async function findPageFiles(dir: string): Promise<string[]> {
  const results: string[] = []
  const entries = await fs.readdir(dir, { withFileTypes: true })

  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === "api" || entry.name === "node_modules") continue
      results.push(...(await findPageFiles(fullPath)))
    } else if (/^page\.(tsx|ts|jsx|js)$/.test(entry.name)) {
      results.push(fullPath)
    }
  }
  return results
}

function routeFromFile(appDir: string, file: string): { route: string; publicGroup: boolean } {
  const relative = path.relative(appDir, path.dirname(file)).split(path.sep)
  const routeSegments: string[] = []
  let publicGroup = false

  for (const segment of relative) {
    if (!segment || segment === ".") continue
    if (segment.startsWith("(") && segment.endsWith(")")) {
      if (segment === "(public)") publicGroup = true
      continue
    }
    routeSegments.push(segment)
  }

  return {
    route: `/${routeSegments.join("/")}`.replace(/\/$/, "") || "/",
    publicGroup,
  }
}

function analyzeLengths(title: string | null, description: string | null) {
  const titleLength = title?.length ?? 0
  const descriptionLength = description?.length ?? 0
  return {
    titleLength,
    descriptionLength,
    titleTooLong: titleLength > TITLE_MAX,
    titleTooShort: titleLength > 0 && titleLength < TITLE_MIN,
    descriptionTooLong: descriptionLength > DESCRIPTION_MAX,
    descriptionTooShort: descriptionLength > 0 && descriptionLength < DESCRIPTION_MIN,
  }
}

function buildIssues(page: Omit<SeoPage, "issues">): string[] {
  const issues: string[] = []
  if (!page.hasTitle) issues.push("Titre SEO manquant")
  else if (page.titleTooLong) issues.push(`Titre trop long (> ${TITLE_MAX} caractères)`)
  else if (page.titleTooShort) issues.push(`Titre trop court (< ${TITLE_MIN} caractères)`)

  if (!page.hasDescription) issues.push("Méta description manquante")
  else if (page.descriptionTooLong)
    issues.push(`Méta description trop longue (> ${DESCRIPTION_MAX} caractères)`)
  else if (page.descriptionTooShort)
    issues.push(`Méta description trop courte (< ${DESCRIPTION_MIN} caractères)`)

  if (!page.canonical) issues.push("URL canonique non déclarée")
  if (!page.indexable) issues.push("Page non indexable")

  return issues
}

function duplicateGroups(pages: SeoPage[], key: "title" | "description"): SeoDuplicate[] {
  const groups = new Map<string, string[]>()
  for (const page of pages) {
    const value = page[key]
    if (!value) continue
    const normalized = value.trim().toLowerCase()
    if (!groups.has(normalized)) groups.set(normalized, [])
    groups.get(normalized)!.push(page.route)
  }
  return Array.from(groups.entries())
    .filter(([, routes]) => routes.length > 1)
    .map(([value, routes]) => ({
      value: pages.find((page) => (page[key] ?? "").trim().toLowerCase() === value)?.[key] ?? value,
      routes,
    }))
}

export async function auditSeo(): Promise<SeoAudit> {
  const appDir = path.join(process.cwd(), "app")
  const files = await findPageFiles(appDir)
  files.sort()

  // Métadonnées de base du layout racine (template de titre, description).
  const rootLayoutCandidates = ["layout.tsx", "layout.ts", "layout.jsx", "layout.js"]
  let layoutBlock: string | null = null
  let layoutSource = ""
  for (const candidate of rootLayoutCandidates) {
    const layoutPath = path.join(appDir, candidate)
    if (await fileExists(layoutPath)) {
      layoutSource = await fs.readFile(layoutPath, "utf8")
      layoutBlock = extractMetadataBlock(layoutSource)
      break
    }
  }

  const baseTitle = layoutBlock ? extractTitle(layoutBlock) : { title: null, template: null }
  const baseDescription = layoutBlock ? extractString(layoutBlock, "description") : null
  const siteUrl =
    layoutSource.match(/metadataBase\s*:\s*new URL\(\s*['"`]([^'"`]+)['"`]/)?.[1] ??
    FALLBACK_SITE_URL

  const pages: SeoPage[] = []

  for (const file of files) {
    const source = await fs.readFile(file, "utf8")
    const block = extractMetadataBlock(source)
    const { route, publicGroup } = routeFromFile(appDir, file)
    const dynamic = /\[[^\]]+\]/.test(route)

    const pageTitle = block ? extractTitle(block) : { title: null, template: null }
    const title = pageTitle.title ?? baseTitle.title
    const description = (block ? extractString(block, "description") : null) ?? baseDescription
    const canonical = block ? extractCanonical(block) : null
    const robots = block ? extractRobots(block) : null

    const lengths = analyzeLengths(title, description)
    const nonIndexableByRobots = Boolean(robots && /index\s*=\s*false/.test(robots))
    const indexable = publicGroup && !nonIndexableByRobots && !dynamic

    const partial: Omit<SeoPage, "issues"> = {
      route,
      file: path.relative(process.cwd(), file).split(path.sep).join("/"),
      group: publicGroup ? "public" : "app",
      title,
      description,
      canonical,
      robots,
      ...lengths,
      hasTitle: Boolean(title),
      hasDescription: Boolean(description),
      indexable,
      dynamic,
    }

    pages.push({ ...partial, issues: buildIssues(partial) })
  }

  // Les routes dynamiques et l'espace privé ne sont pas des pages SEO
  // comparables : on les conserve dans l'inventaire mais on les exclut de
  // l'analyse de duplication éditoriale.
  const seoPages = pages.filter((page) => page.group === "public" && !page.dynamic)

  const titles = duplicateGroups(seoPages, "title")
  const descriptions = duplicateGroups(seoPages, "description")

  const summary = {
    total: seoPages.length,
    complete: seoPages.filter(
      (page) => page.hasTitle && page.hasDescription && page.indexable && page.issues.length === 0
    ).length,
    missingTitle: seoPages.filter((page) => !page.hasTitle).length,
    missingDescription: seoPages.filter((page) => !page.hasDescription).length,
    duplicateTitles: titles.reduce((total, group) => total + group.routes.length, 0),
    duplicateDescriptions: descriptions.reduce((total, group) => total + group.routes.length, 0),
    tooLongTitles: seoPages.filter((page) => page.titleTooLong).length,
    tooShortTitles: seoPages.filter((page) => page.titleTooShort).length,
    tooLongDescriptions: seoPages.filter((page) => page.descriptionTooLong).length,
    tooShortDescriptions: seoPages.filter((page) => page.descriptionTooShort).length,
    indexable: pages.filter((page) => page.indexable).length,
    nonIndexable: pages.filter((page) => !page.indexable).length,
    dynamicRoutes: pages.filter((page) => page.dynamic).length,
  }

  return {
    generatedAt: new Date().toISOString(),
    pages,
    summary,
    duplicates: {
      titles,
      descriptions,
    },
    base: {
      titleTemplate: baseTitle.template,
      defaultTitle: baseTitle.title,
      defaultDescription: baseDescription,
      siteUrl,
    },
  }
}
