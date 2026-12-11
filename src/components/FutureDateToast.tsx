import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useEffect } from 'react';

export type AppToastVariant = 'error' | 'success';

export interface AppToastNotice {
  id: number;
  message: string;
  variant: AppToastVariant;
}

/** Backward-compatible alias used by existing future-date callers. */
export type FutureDateNotice = AppToastNotice;

interface AppToastProps {
  notice: AppToastNotice | null;
  onDismiss: () => void;
  durationMs?: number;
}

const TOAST_STYLES: Record<
  AppToastVariant,
  { container: string; iconWrap: string; icon: typeof AlertCircle; dismissLabel: string }
> = {
  error: {
    container: 'border-white/15',
    iconWrap: 'border-[#FB7185]/30 bg-[#351722] text-[#FB7185]',
    icon: AlertCircle,
    dismissLabel: 'Dismiss notice',
  },
  success: {
    container: 'border-[#10B981]/35',
    iconWrap: 'border-[#34D399]/30 bg-[#0D2E27] text-[#34D399]',
    icon: CheckCircle2,
    dismissLabel: 'Dismiss confirmation',
  },
};

export function AppToast({ notice, onDismiss, durationMs = 3500 }: AppToastProps) {
  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [notice, onDismiss, durationMs]);

  if (!notice) {
    return null;
  }

  const styles = TOAST_STYLES[notice.variant];
  const Icon = styles.icon;

  return (
    <div
      role={notice.variant === 'error' ? 'alert' : 'status'}
      aria-live={notice.variant === 'error' ? 'assertive' : 'polite'}
      className={`fixed inset-x-4 bottom-6 z-[100] mx-auto flex w-auto max-w-md items-center justify-between gap-3 rounded-2xl border bg-[#12151E]/95 px-4 py-3 text-sm text-white shadow-[0_20px_60px_rgba(0,0,0,0.75)] backdrop-blur-md sm:left-1/2 sm:right-auto sm:w-max sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 ${styles.container}`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${styles.iconWrap}`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <p className="font-medium leading-snug text-[#F3F4F6]">{notice.message}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={styles.dismissLabel}
        className="shrink-0 rounded-lg p-1.5 text-[#8A94A6] transition hover:bg-white/10 hover:text-white cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Backward-compatible named export. */
export const FutureDateToast = AppToast;

