"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface VendorPaginationProps {
  currentPage: number
  totalPages: number
  totalItems: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
  disabled?: boolean
  sectionName?: string
}

export function VendorPagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  disabled = false,
  sectionName,
}: VendorPaginationProps) {
  if (totalPages <= 1 && totalItems === 0) {
    return null
  }

  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const endItem = Math.min(currentPage * pageSize, totalItems)

  const pages = getPageNumbers(currentPage, totalPages)

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border/70 pt-4">
      <div className="flex items-center gap-4 flex-wrap">
        <p className="text-sm text-muted-foreground">
          {sectionName ? `${sectionName} : ` : ""}
          {totalItems === 0 ? "Aucun élément" : `${startItem}–${endItem} sur ${totalItems}`}
        </p>

        <Select
          value={pageSize}
          onValueChange={(value) => onPageSizeChange(Number(value))}
          disabled={disabled}
        >
          <SelectTrigger className="w-[110px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={10}>10 par page</SelectItem>
            <SelectItem value={20}>20 par page</SelectItem>
            <SelectItem value={50}>50 par page</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(1)}
          disabled={disabled || currentPage === 1}
          aria-label="Première page"
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={disabled || currentPage === 1}
          aria-label="Page précédente"
        >
          <ChevronLeft className="size-4" />
        </Button>

        {pages.map((page, index) => (
          <Button
            key={String(page) + index}
            variant={page === currentPage ? "default" : "outline"}
            size="sm"
            onClick={() => page !== "ellipsis" && onPageChange(page as number)}
            disabled={disabled || page === "ellipsis"}
            className="min-w-[36px] h-8"
            aria-label={page === currentPage ? `Page ${page}, actuelle` : page === "ellipsis" ? "..." : `Page ${page}`}
            aria-current={page === currentPage ? "page" : undefined}
          >
            {page === "ellipsis" ? (
              <span className="text-muted-foreground">…</span>
            ) : (
              page
            )}
          </Button>
        ))}

        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={disabled || currentPage === totalPages}
          aria-label="Page suivante"
        >
          <ChevronRight className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(totalPages)}
          disabled={disabled || currentPage === totalPages}
          aria-label="Dernière page"
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  )
}

function getPageNumbers(currentPage: number, totalPages: number): (number | "ellipsis")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }

  const pages: (number | "ellipsis")[] = []

  // Always show first page
  pages.push(1)

  if (currentPage > 4) {
    pages.push("ellipsis")
  }

  const start = Math.max(2, currentPage - 1)
  const end = Math.min(totalPages - 1, currentPage + 1)

  for (let i = start; i <= end; i++) {
    pages.push(i)
  }

  if (currentPage < totalPages - 3) {
    pages.push("ellipsis")
  }

  // Always show last page
  if (totalPages > 1) {
    pages.push(totalPages)
  }

  return pages
}

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"