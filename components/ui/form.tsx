"use client"

import * as React from "react"
import {
  Controller,
  FormProvider,
  useForm,
  useFormContext,
  type Control,
  type ControllerRenderProps,
  type FieldPath,
  type FieldValues,
} from "react-hook-form"
import * as LabelPrimitive from "@radix-ui/react-label"

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root ref={ref} className={className} {...props} />
))
Label.displayName = "Label"

/** Contexte indiquant le nom du champ en cours de rendu (défini par FormField). */
const CurrentFieldContext = React.createContext<string | undefined>(undefined)

/** FormProvider standard : reçoit directement le retour de useForm(). */
export const Form = FormProvider

type FormFieldProps<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> = {
  control?: Control<TFieldValues>
  name: TName
  render: (props: {
    field: ControllerRenderProps<TFieldValues, TName> & { checked: boolean | undefined }
    formState: {
      errors: ReturnType<typeof useFormContext>["formState"]["errors"]
      isSubmitting: boolean
    }
  }) => React.ReactNode
}

export function FormField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({ control, name, render }: FormFieldProps<TFieldValues, TName>) {
  const methods = useFormContext<TFieldValues>()
  const effectiveControl = control ?? methods.control

  return (
    <Controller
      control={effectiveControl}
      name={name}
      render={({ field, formState }) => (
        <CurrentFieldContext.Provider value={String(name)}>
          {render({
            field: {
              ...field,
              checked: typeof field.value === "boolean" ? field.value : undefined,
            },
            formState: {
              errors: formState.errors,
              isSubmitting: formState.isSubmitting,
            },
          })}
        </CurrentFieldContext.Provider>
      )}
    />
  )
}

export const FormItem = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={className} {...props} />
))
FormItem.displayName = "FormItem"

export const FormLabel = React.forwardRef<
  React.ElementRef<typeof Label>,
  React.ComponentPropsWithoutRef<typeof Label>
>(({ className, ...props }, ref) => (
  <Label ref={ref} className={className} {...props} />
))
FormLabel.displayName = "FormLabel"

export const FormControl = React.forwardRef<
  HTMLElement,
  React.HTMLAttributes<HTMLElement>
>(({ className, children, ...props }, ref) => (
  <span ref={ref} className={className} {...props}>{children}</span>
))
FormControl.displayName = "FormControl"

export const FormMessage = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, children, ...props }, ref) => {
  const methods = useFormContext()
  const currentField = React.useContext(CurrentFieldContext)
  const error = currentField
    ? (methods.getFieldState(currentField)?.error as any)
    : undefined
  const message = children ?? (error?.message ?? null)

  if (!message) return null

  return (
    <div ref={ref} className={className} {...props}>
      {message}
    </div>
  )
})
FormMessage.displayName = "FormMessage"

export { useForm }
export type {
  Control,
  ControllerRenderProps,
  FieldPath,
  FieldValues,
  UseFormReturn,
} from "react-hook-form"
