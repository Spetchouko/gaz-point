import { redirect } from "next/navigation"

export default function LegacyAdminPubliciteNouvellePage() {
  redirect("/dashboard/admin/publicite-platform/campagnes/nouvelle")
}
