"use client"

import { Button } from "@/components/ui/button"

export interface TablePaginationData {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

interface TablePaginationProps {
  pagination: TablePaginationData
  onPageChange: (page: number) => void
  disabled?: boolean
}

/**
 * Pagination compacte pour les listes administratives.
 * Elle n'affiche rien lorsqu'une seule page suffit : aucun bruit visuel
 * supplémentaire sur les petites données.
 */
export function TablePagination({ pagination, onPageChange, disabled = false }: TablePaginationProps) {
  const { page, pageSize, total, totalPages } = pagination
  if (total <= pageSize) return null

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const pages = Math.max(1, totalPages)

  return (
    <div className="flex flex-col gap-3 border-t px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <span>
        {from}–{to} sur {total}
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Précédent
        </Button>
        <span className="tabular-nums">Page {page} / {pages}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || page >= pages}
          onClick={() => onPageChange(page + 1)}
        >
          Suivant
        </Button>
      </div>
    </div>
  )
}
