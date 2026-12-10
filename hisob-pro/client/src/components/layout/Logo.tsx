import clsx from 'clsx';

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div className={clsx('flex items-center gap-2.5', className)}>
      <img src="/favicon.svg" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-xl shadow-lg shadow-brand-500/30" />
      {!compact && (
        <div className="leading-none">
          <div className="text-[15px] font-black tracking-tight">
            <span className="bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 bg-clip-text tracking-[0.12em] text-transparent">GANJ</span>
          </div>
        </div>
      )}
    </div>
  );
}
