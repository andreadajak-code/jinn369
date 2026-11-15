import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "glow-btn relative overflow-hidden inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-bold font-display tracking-wide shadow-lg ring-offset-background transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90 [--btn-glow:var(--primary)] shadow-[0_0_0.5em_hsl(var(--primary)/0.4)] hover:shadow-[0_0_1em_hsl(var(--primary)/0.65)] hover:animate-[btn-ring-pulse_1s_ease-out]",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 [--btn-glow:var(--destructive)] shadow-[0_0_0.5em_hsl(var(--destructive)/0.4)] hover:shadow-[0_0_1em_hsl(var(--destructive)/0.65)] hover:animate-[btn-ring-pulse_1s_ease-out]",
        outline: "border border-border bg-transparent hover:bg-secondary hover:border-primary/50",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80 [--btn-glow:var(--secondary)] hover:animate-[btn-ring-pulse_1s_ease-out]",
        ghost: "hover:bg-secondary hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        jinn: "bg-gradient-to-r from-jinn-violet to-jinn-violet-glow text-primary-foreground [--btn-glow:var(--primary)] shadow-[0_0_0.5em_hsl(var(--primary)/0.4)] hover:shadow-[0_0_1em_hsl(var(--primary)/0.65)] hover:animate-[btn-ring-pulse_1s_ease-out] hover:-translate-y-0.5 active:translate-y-0",
        ember: "bg-gradient-to-r from-jinn-ember to-jinn-ember-glow text-primary-foreground [--btn-glow:var(--accent)] shadow-[0_0_0.5em_hsl(var(--accent)/0.4)] hover:shadow-[0_0_1em_hsl(var(--accent)/0.65)] hover:animate-[btn-ring-pulse_1s_ease-out] hover:-translate-y-0.5 active:translate-y-0",
        glass: "glass-card text-foreground hover:bg-secondary/80 border border-border/50",
      },
      size: {
        default: "h-10 px-5 py-2 rounded-full",
        sm: "h-9 rounded-full px-4",
        lg: "h-12 rounded-full px-8 text-base",
        xl: "h-14 rounded-full px-10 text-lg",
        icon: "h-10 w-10 rounded-full",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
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
