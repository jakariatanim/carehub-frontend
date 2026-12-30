import { Inbox } from 'lucide-react';

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--navbar)] p-6 text-center text-[var(--muted)]">
      <Inbox className="h-7 w-7" />
      <p className="text-base">{message}</p>
    </div>
  );
}
