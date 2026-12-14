import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { motion } from "motion/react";
import { cn } from "../../lib/utils";

/* ─────────────────────────── Button (shadcn + CVA) ─────────────────────────── */
export const buttonVariants = cva(
  "pressable inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[8px] text-[13.5px] font-medium focus-visible:outline-none disabled:pointer-events-none disabled:opacity-45 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]",
        secondary:
          "bg-secondary text-secondary-foreground border border-[#2a2a36] hover-surface",
        outline:
          "bg-transparent text-foreground border border-[#2d2d3a] hover-surface",
        ghost:
          "bg-transparent text-muted-foreground hover:text-foreground hover:bg-white/[0.05]",
        destructive:
          "bg-[#dc2626]/15 text-[#fca5a5] border border-[#f87171]/30 hover:bg-[#dc2626]/25",
        verified:
          "bg-[#34d399]/14 text-[#6ee7b7] border border-[#34d399]/30 hover:bg-[#34d399]/22",
      },
      size: {
        sm: "h-[34px] px-3 text-[13px]",
        default: "h-[40px] px-4",
        lg: "h-[44px] px-5 text-[14px]",
        icon: "h-[36px] w-[36px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = "Button";

/* ─────────────────────────── Card (Machined Obsidian) ─────────────────────────── */
export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => <div className={cn("enclave-plate rounded-[14px]", className)} {...props} />;

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => (
  <div
    className={cn(
      "flex flex-wrap items-start justify-between gap-3 border-b border-[#1e1e26] px-5 py-4",
      className
    )}
    {...props}
  />
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  className,
  ...props
}) => (
  <h2
    className={cn("text-[15.5px] font-medium tracking-[-0.015em] text-foreground", className)}
    {...props}
  />
);

export const CardDescription: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({
  className,
  ...props
}) => <p className={cn("text-[13px] text-muted-foreground mt-0.5", className)} {...props} />;

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => <div className={cn("p-5", className)} {...props} />;

/* ─────────────────────────── Input / Textarea (Inset) ─────────────────────────── */
export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "enclave-inset flex h-[40px] w-full rounded-[8px] px-3 text-[13.5px] text-foreground placeholder:text-[#63636e] transition-colors focus:outline-none focus:border-primary/65",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "enclave-inset flex w-full rounded-[8px] p-3 text-[13.5px] text-foreground placeholder:text-[#63636e] transition-colors focus:outline-none focus:border-primary/65",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

/* ─────────────────────────── Badge (Semantic Status) ─────────────────────────── */
const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium border",
  {
    variants: {
      variant: {
        neutral: "bg-[#181820] text-muted-foreground border-[#262632]",
        gold: "bg-primary/12 text-primary border-primary/25",
        verified: "bg-[#34d399]/12 text-[#6ee7b7] border-[#34d399]/25",
        warning: "bg-[#f59e0b]/12 text-[#fcd34d] border-[#f59e0b]/25",
        danger: "bg-[#f87171]/12 text-[#fca5a5] border-[#f87171]/25",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export const Badge: React.FC<BadgeProps> = ({ className, variant, ...props }) => (
  <span className={cn(badgeVariants({ variant }), className)} {...props} />
);

/* ─────────────────────────── SegmentedControl (Spring layoutId) ─────────────────────────── */
export function SegmentedControl<T extends string>({
  layoutGroupId,
  value,
  onChange,
  options,
  className,
}: {
  layoutGroupId: string;
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string }>;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "enclave-inset relative inline-flex items-center rounded-[9px] p-0.5 text-[13px]",
        className
      )}
      role="group"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "pressable relative z-10 px-3 py-1.5 rounded-[7px] font-medium transition-colors cursor-pointer",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground/85"
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutGroupId}
                transition={{ type: "spring", duration: 0.3, bounce: 0 }}
                className="absolute inset-0 -z-10 rounded-[7px] bg-[#22222b] border border-[#30303e]"
              />
            )}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────── Skeleton ─────────────────────────── */
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn("animate-pulse rounded-[6px] bg-white/[0.06]", className)} />
);
