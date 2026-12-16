import type { ComponentProps } from "react"
import { Loader2Icon } from "lucide-react"
import { cn } from "@/lib/utils"

// shadcn radix-nova. Use a local animation also on routes without Tailwind.
function Spinner({ className, size = 16, ...props }: ComponentProps<typeof Loader2Icon>) {
  return (
    <Loader2Icon
      data-slot="spinner"
      size={size}
      role={props["aria-hidden"] ? undefined : "status"}
      aria-label={props["aria-hidden"] ? undefined : "Caricamento"}
      className={cn("astra-spinner", className)}
      {...props}
    />
  )
}

export { Spinner }
