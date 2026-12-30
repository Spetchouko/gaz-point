"use client"

import { useState } from "react"
import { Plus, Minus } from "lucide-react"
import { cn } from "@/lib/utils"

interface FaqItem {
  question: string
  answer: string
}

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [openIds, setOpenIds] = useState<Set<number>>(new Set())

  const isOpen = (index: number) => openIds.has(index)

  const toggle = (index: number) => {
    setOpenIds((prev) => {
      const next = new Set(prev)
      if (next.has(index)) {
        next.delete(index)
      } else {
        next.add(index)
      }
      return next
    })
  }

  return (
    <div className="space-y-3">
      {items.map((item, index) => {
        const opened = isOpen(index)
        return (
          <div
            key={index}
            className={cn(
              "group border border-border rounded-lg bg-card transition-all duration-200",
              opened
                ? "bg-muted/30 border-primary/50"
                : "hover:bg-muted/50 hover:border-border"
            )}
          >
            <button
              onClick={() => toggle(index)}
              aria-expanded={opened}
              aria-controls={`faq-answer-${index}`}
              className="w-full flex items-center justify-between gap-4 px-4 py-3.5 text-left text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 rounded-lg"
            >
              <span className="text-left truncate">{item.question}</span>
              <span
                aria-hidden="true"
                className={cn(
                  "size-7 rounded-full flex items-center justify-center border transition-colors duration-200 shrink-0",
                  opened
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {opened ? <Minus className="size-4" /> : <Plus className="size-4" />}
              </span>
            </button>
            <div
              id={`faq-answer-${index}`}
              className={cn(
                "overflow-hidden transition-all duration-300 ease-out",
                opened
                  ? "max-h-[600px] opacity-100 mt-0 border-t border-border pt-3 px-4 pb-3.5"
                  : "max-h-0 opacity-0 mt-0 border-t border-transparent pt-0 pb-0"
              )}
            >
              <p className="text-sm text-muted-foreground leading-relaxed">
                {item.answer}
              </p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
