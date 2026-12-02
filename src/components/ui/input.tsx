import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, invalid, ...props }, ref) => (
  <input
    type={type}
    ref={ref}
    aria-invalid={invalid || undefined}
    className={cn(
      // 16px minimum sur mobile : évite le zoom automatique d'Android/iOS
      "flex h-11 w-full rounded-lg border border-input bg-card px-3 text-base shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm",
      invalid && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/25",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";

export { Input };
