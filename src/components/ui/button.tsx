import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

// In-app buttons are black pills.
//
// The accents are not used for buttons: orange and azure signal WHICH
// PORTAL you are in, and spending them on every action would make the
// role signal meaningless. The two exceptions are the landing page's
// role-choice calls to action (the `student` and `employer` variants
// below, which are also the only 8px-radius buttons in the product) and
// the action on a featured card.
//
// The focus ring reads --portal-ring, so it is orange for students,
// azure for employers and black on neutral pages, without any component
// having to know which portal it is in.
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-label-lg ring-offset-background transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2 disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:stroke-[1.5]",
  {
    variants: {
      variant: {
        default: "bg-ink text-surface hover:bg-dark-gray disabled:bg-hairline disabled:text-muted-foreground disabled:cursor-not-allowed",
        // "Needs action" amber. The palette has no red, so this is not a
        // danger colour so much as an attention one.
        destructive: "bg-attention text-surface hover:bg-attention/90",
        outline: "border border-ink bg-transparent text-ink hover:bg-surface-subtle",
        secondary: "bg-surface-subtle text-ink hover:bg-hairline",
        ghost: "text-ink hover:bg-surface-subtle",
        link: "text-ink underline-offset-4 hover:underline",
        // Landing role CTAs. 8px radius, and the only place a raw accent
        // fill is used for a button. Black on orange measures 5.6:1;
        // white on orange would fail, which is why it is not used.
        student: "rounded-cta bg-student text-on-student hover:bg-student-mid",
        employer: "rounded-cta bg-employer text-on-employer hover:bg-employer-deep",
        // Kept so existing `hero` usages keep compiling; both now render
        // as the standard black pill rather than a shadowed, scaling one.
        hero: "bg-ink text-surface hover:bg-dark-gray",
        heroOutline: "border border-ink bg-transparent text-ink hover:bg-surface-subtle",
      },
      size: {
        // 44px on touch, per the design system's minimum target size.
        default: "h-11 px-4 sm:h-10",
        sm: "h-9 px-3 text-label-md",
        lg: "h-12 px-8 text-body-lg",
        xl: "h-14 px-10 text-body-lg",
        icon: "h-11 w-11 sm:h-10 sm:w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
  VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
