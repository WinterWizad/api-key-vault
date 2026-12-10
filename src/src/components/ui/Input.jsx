import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export default function Input({ 
  label, 
  error, 
  className,
  ...props 
}) {
  return (
    <div className="space-y-1">
      {label && (
        <label className="block text-sm font-medium text-ink">
          {label}
        </label>
      )}
      <input
        className={twMerge(
          clsx(
            'w-full px-3 py-2 border border-hairline bg-white text-ink placeholder-muted focus:outline-none focus:border-ink transition-colors',
            error && 'border-error',
            className
          )
        )}
        {...props}
      />
      {error && (
        <p className="text-xs text-error">{error}</p>
      )}
    </div>
  );
}