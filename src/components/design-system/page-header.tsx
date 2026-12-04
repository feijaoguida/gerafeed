import * as React from "react";
import { cn } from "@/lib/cn";

export interface PageHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  breadcrumb?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({
  title,
  description,
  icon,
  breadcrumb,
  badge,
  actions,
  className,
  ...props
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-x-6 gap-y-4 pb-6 border-b border-border/80",
        className
      )}
      {...props}
    >
      <div className="flex-1 min-w-[260px] sm:min-w-[340px] space-y-2">
        {breadcrumb && <div>{breadcrumb}</div>}
        <div className="flex items-start gap-3.5">
          {icon && (
            <div className="mt-0.5 h-10 w-10 rounded-xl bg-gradient-to-br from-[#2563EB]/10 to-[#7C3AED]/10 text-primary flex items-center justify-center shrink-0 border border-primary/10">
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground leading-tight break-words">
                {title}
              </h1>
              {badge && <div className="shrink-0">{badge}</div>}
            </div>
            {description && (
              <p className="font-sans text-sm sm:text-base text-muted-foreground max-w-3xl leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>
      </div>

      {actions && (
        <div className="flex items-center gap-2.5 flex-wrap shrink-0 max-w-full w-full sm:w-auto sm:self-center">
          {actions}
        </div>
      )}
    </div>
  );
}
