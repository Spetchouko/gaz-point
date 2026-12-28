"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronDown, Plus, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

export type CatalogOption = {
  value: string
  label: string
}

type CatalogComboboxProps = {
  /** Identifiant du champ pour l'accessibilité. */
  id: string
  /** Libellé affiché au-dessus du champ. */
  label: string
  /** Valeur actuellement sélectionnée. */
  value: string
  /** Appelée quand une valeur est sélectionnée ou saisie. */
  onValueChange: (value: string) => void
  /** Options disponibles (chargées depuis la base de données). */
  options: CatalogOption[]
  /** Texte placeholder. */
  placeholder?: string
  /** Empêche la saisie si le composant est en cours d'enregistrement. */
  disabled?: boolean
  /** Texte de l'option d'ajout quand la valeur n'existe pas. */
  addLabel?: string
  /** Texte de l'option "aucune correspondance". */
  noMatchLabel?: string
}

export function CatalogCombobox({
  id,
  label,
  value,
  onValueChange,
  options,
  placeholder = "Rechercher ou saisir…",
  disabled = false,
  addLabel = "Ajouter",
  noMatchLabel = "Aucune correspondance",
}: CatalogComboboxProps) {
  const inputId = `${id}-input`
  const listboxId = `${id}-listbox`
  const containerRef = useRef<HTMLDivElement>(null)

  // `typing` est ce que l'utilisateur est en train de saisir, distinct de `value`.
  const [typing, setTyping] = useState(value)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const hasTyping = typing.trim().length > 0

  // Options filtrées par la saisie (insensible à la casse).
  const filteredOptions = useMemo<CatalogOption[]>(() => {
    const key = typing.trim().toLowerCase()
    if (!key) return options
    return options.filter((opt) => opt.label.toLowerCase().includes(key))
  }, [typing, options])

  // Vérifie si la saisie correspond exactement à une option existante.
  const exactMatch = useMemo(() => {
    if (!hasTyping) return null
    const key = typing.trim().toLowerCase()
    return options.find((opt) => opt.label.toLowerCase() === key) ?? null
  }, [typing, options, hasTyping])

  // Valeur affichée dans l'input : l'option exacte si trouvée, sinon la saisie.
  const displayValue = exactMatch ? exactMatch.label : typing

  const close = useCallback(() => setOpen(false), [])
  const resetActive = useCallback(() => setActiveIndex(-1), [])

  const emit = useCallback(
    (nextValue: string) => {
      onValueChange(nextValue)
    },
    [onValueChange]
  )

  const commit = useCallback(
    (nextValue: string) => {
      emit(nextValue)
      setTyping(nextValue)
      close()
      resetActive()
    },
    [emit, close, resetActive]
  )

  // Fermeture au clic extérieur.
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        close()
        resetActive()
      }
    }
    document.addEventListener("pointerdown", handlePointerDown)
    return () => document.removeEventListener("pointerdown", handlePointerDown)
  }, [open, close, resetActive])

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const text = event.target.value
    setTyping(text)
    setOpen(true)
    setActiveIndex(-1)
  }

  const handleBlur = () => {
    if (exactMatch) {
      commit(exactMatch.label)
    } else if (!hasTyping) {
      setTyping(value)
    } else {
      commit(typing)
    }
    close()
    resetActive()
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setTyping(value)
      close()
      resetActive()
      return
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      if (!open) {
        setOpen(true)
        return
      }
      const total = filteredOptions.length + (hasTyping && !exactMatch ? 1 : 0)
      if (total === 0) return
      const delta = event.key === "ArrowDown" ? 1 : -1
      setActiveIndex((current) => {
        if (current === -1) return delta > 0 ? 0 : total - 1
        return (current + delta + total) % total
      })
      return
    }

    if (event.key === "Enter" && open) {
      event.preventDefault()
      const totalOptions = filteredOptions.length
      const hasAddOption = hasTyping && !exactMatch

      if (activeIndex >= 0 && activeIndex < totalOptions) {
        commit(filteredOptions[activeIndex].label)
      } else if (hasAddOption && activeIndex === totalOptions) {
        commit(typing)
      } else if (totalOptions === 1 && !hasAddOption) {
        commit(filteredOptions[0].label)
      } else {
        setActiveIndex(0)
      }
    }
  }

  return (
    <div ref={containerRef} className="relative min-w-0">
      <div className="relative">
        <Input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
          }
          autoComplete="off"
          disabled={disabled}
          value={displayValue}
          placeholder={placeholder}
          onChange={handleChange}
          onFocus={() => setOpen(true)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className={cn("h-11 w-full pr-12 text-sm", disabled && "opacity-50")}
        />
        {typing && !disabled && (
          <button
            type="button"
            aria-label="Vider le champ"
            title="Vider le champ"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setTyping("")
              setOpen(true)
              setActiveIndex(-1)
            }}
            className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
        <button
          type="button"
          aria-label="Ouvrir la liste"
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setOpen(true)
            setActiveIndex(-1)
          }}
          className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ChevronDown className="size-4" aria-hidden />
        </button>
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={label}
          className="absolute left-0 right-0 z-50 mt-1 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-1 text-sm text-popover-foreground shadow-lg"
        >
          {filteredOptions.map((option, index) => {
            const isSelected = option.label === value
            return (
              <li
                key={option.label}
                id={`${listboxId}-option-${index}`}
                role="option"
                aria-selected={isSelected}
              >
                <button
                  type="button"
                  disabled={disabled}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => commit(option.label)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors",
                    activeIndex === index || isSelected
                      ? "bg-primary/10 text-primary"
                      : "hover:bg-muted"
                  )}
                >
                  <span className="min-w-0 truncate">{option.label}</span>
                  {isSelected && <Plus className="size-3.5 shrink-0" aria-hidden />}
                </button>
              </li>
            )
          })}

          {hasTyping && !exactMatch && (
            <li
              id={`${listboxId}-option-add`}
              role="option"
              aria-selected={false}
              aria-disabled={disabled}
            >
              <button
                type="button"
                disabled={disabled}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => commit(typing)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                  disabled
                    ? "opacity-50 cursor-not-allowed"
                    : "bg-primary/10 text-primary hover:bg-primary/20"
                )}
              >
                <span className="min-w-0 truncate font-medium">
                  {addLabel} « {typing.trim()} »
                </span>
                <Plus className="size-3.5 shrink-0" aria-hidden />
              </button>
            </li>
          )}

          {hasTyping && !exactMatch && filteredOptions.length === 0 && (
            <li role="presentation" className="px-3 py-2 text-xs text-muted-foreground">
              {noMatchLabel} : « {typing.trim()} »
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
