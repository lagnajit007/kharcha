import type { ReactNode } from "react";
import { EmptyState } from "@/components/arc/empty-state/empty-state";

/** Placeholder screen used until each milestone builds the real page. */
export function PageStub({
  title,
  emptyTitle,
  description,
  icon,
  action,
}: {
  title: string;
  emptyTitle: string;
  description: string;
  icon: ReactNode;
  action?: ReactNode;
}) {
  return (
    <>
      <h1 className="pt-2 font-heading text-[length:var(--text-2xl)] font-semibold tracking-[var(--tracking-display)]">
        {title}
      </h1>
      <div className="flex flex-1 items-center">
        <EmptyState title={emptyTitle} description={description} icon={icon} action={action} />
      </div>
    </>
  );
}
