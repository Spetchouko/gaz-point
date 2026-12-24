"use client"

import { useEffect, useCallback } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import Image from "next/image"

interface PaymentMethodModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectManualDeposit: () => void
}

export function PaymentMethodModal({
  open,
  onOpenChange,
  onSelectManualDeposit,
}: PaymentMethodModalProps) {
  const handleClose = useCallback(() => {
    onOpenChange(false)
  }, [onOpenChange])

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleClose()
      }
    },
    [handleClose]
  )

  useEffect(() => {
    if (open) {
      document.addEventListener("keydown", handleKeyDown)
      document.body.style.overflow = "hidden"
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown)
      document.body.style.overflow = "unset"
    }
  }, [open, handleKeyDown])

  if (!open) return null

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="max-w-sm w-full mx-auto animate-in fade-in-0 zoom-in-95 duration-200"
        showCloseButton={false}
      >
        {/* Close button at top right */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleClose}
          className="absolute right-4 top-4 z-10 text-muted-foreground hover:text-foreground hover:bg-accent rounded-full"
          aria-label="Fermer"
        >
          <X className="size-4" />
        </Button>

        <div className="p-4 space-y-4 pt-8">
          {/* Header - Centered Title */}
          <div className="text-center">
            <h3 className="text-lg font-semibold text-foreground">
              Payer mon abonnement
            </h3>
          </div>

          {/* Payment Methods Cards - Vertical Stack */}
          <div className="space-y-4">
            {/* Card 1: Dépôt MTN Mobile Money */}
            <Card
              className={cn(
                "border-border shadow-sm hover:shadow-md transition-shadow duration-200 cursor-pointer",
                "bg-card"
              )}
              onClick={onSelectManualDeposit}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  {/* MTN Logo */}
                  <div className="flex-shrink-0 size-12 rounded-lg bg-green-50 flex items-center justify-center border border-green-200">
                    <Image
                      src="/brand/mtn-momo-logo.png"
                      alt="MTN Mobile Money"
                      width={40}
                      height={40}
                      className="object-contain"
                      unoptimized
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-medium text-foreground text-wrap leading-tight">
                      Dépôt sur MTN Mobile Money
                    </h4>
                    <p className="text-sm text-muted-foreground mt-0.5 leading-normal">
                      Paiement par dépôt manuel
                    </p>
                  </div>
                  <div className="flex-shrink-0 text-green-600">
                    <svg className="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Horizontal Separator */}
            <Separator className="bg-border/50" role="separator" />

            {/* Card 2: Paiement automatique (Coming Soon) */}
            <Card className="border-border shadow-sm opacity-60 relative bg-card/50">
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  {/* Logos Container */}
                  <div className="flex-shrink-0 flex items-center gap-2">
                    <div className="size-10 rounded-lg bg-orange-50 flex items-center justify-center border border-orange-200">
                      <Image
                        src="/brand/orange-money-logo.webp"
                        alt="Orange Money"
                        width={32}
                        height={32}
                        className="object-contain"
                        unoptimized
                      />
                    </div>
                    <div className="size-10 rounded-lg bg-green-50 flex items-center justify-center border border-green-200">
                      <Image
                        src="/brand/mtn-momo-logo.png"
                        alt="MTN Mobile Money"
                        width={32}
                        height={32}
                        className="object-contain"
                        unoptimized
                      />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-medium text-foreground text-wrap leading-tight">
                        Paiement automatique
                      </h4>
                      <Badge
                        variant="destructive"
                        className="text-xs font-medium px-2 py-0.5 flex-shrink-0"
                      >
                        COMING SOON
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground leading-normal">
                      Orange Money et MTN Mobile Money
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}