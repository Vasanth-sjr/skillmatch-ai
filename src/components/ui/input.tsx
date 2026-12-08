import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full rounded-input border border-hairline bg-surface px-3 py-2 text-body-md text-ink ring-offset-background file:border-0 file:bg-transparent file:text-body-md file:text-ink placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-muted-foreground transition-colors duration-state-change ease-state-change",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
