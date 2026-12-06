"use client"

import { useEffect, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"

function ConnexionAdminRedirectContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString())
    params.set("space", "admin")
    router.replace(`/connexion?${params.toString()}`)
  }, [router, searchParams])

  return null
}

export default function ConnexionAdminRedirect() {
  return (
    <Suspense fallback={null}>
      <ConnexionAdminRedirectContent />
    </Suspense>
  )
}