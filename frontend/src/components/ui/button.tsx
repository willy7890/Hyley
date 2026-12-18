import React from "react"
import { cn } from "@/lib/utils"

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost"
  size?: "default" | "sm" | "lg"
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    const variants = {
      default: "bg-primary text-primary-foreground shadow-sm hover:bg-primary-hover hover:shadow-md",
      destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive-hover hover:shadow-md",
      outline: "border bg-card text-foreground hover:bg-accent hover:text-accent-foreground",
      secondary: "bg-secondary text-secondary-foreground hover:bg-accent",
      ghost: "text-foreground hover:bg-accent hover:text-accent-foreground",
    }

    const sizes = {
      default: "h-10 gap-2 px-4 text-sm",
      sm: "h-9 gap-1.5 rounded-lg px-3 text-xs",
      lg: "h-11 gap-2 rounded-lg px-6 text-sm",
    }

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center rounded-lg font-semibold transition-all duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"
