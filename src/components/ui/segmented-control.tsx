import { cn } from "cn"

type SegmentedControlProps<T extends string> = {
  value: T
  onValueChange: (value: T) => void
  options: readonly { value: T; label: string }[]
  "aria-label": string
  disabled?: boolean
  className?: string
}

/** Compact pill tabs: the selected option is raised on a muted track. */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  disabled,
  className,
  ...props
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={props["aria-label"]}
      className={cn("inline-flex gap-0.5 rounded-lg bg-muted p-0.5", className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          disabled={disabled}
          onClick={() => onValueChange(option.value)}
          className={cn(
            "h-7 flex-1 rounded-md px-3 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
            value === option.value && "bg-background text-foreground shadow-sm"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
