import type { ReactNode } from 'react';

interface SpecimenFrameProps {
  title: string;
  meta?: string;
  actions?: ReactNode;
  children: ReactNode;
  testId?: string;
}

export function SpecimenFrame({
  title,
  meta,
  actions,
  children,
  testId,
}: SpecimenFrameProps) {
  return (
    <section
      data-testid={testId}
      className="my-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg overflow-hidden transition-colors"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-hairline)]">
        <div className="min-w-0">
          <h4 className="font-display text-sm font-medium text-[var(--ink-primary)] truncate">
            {title}
          </h4>
          {meta && (
            <p className="text-xs text-[var(--ink-muted)] mt-0.5 truncate">{meta}</p>
          )}
        </div>
        {actions && (
          <div className="flex items-center gap-2 shrink-0">{actions}</div>
        )}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}
