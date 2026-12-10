import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

const variants = {
  active: 'bg-green-100 text-green-800',
  inactive: 'bg-gray-100 text-gray-600',
  shared: 'bg-amber-100 text-amber-800',
  expired: 'bg-red-100 text-red-800',
  default: 'bg-gray-100 text-gray-600',
};

export default function Badge({ children, variant = 'default', className }) {
  return (
    <span
      className={twMerge(
        clsx(
          'inline-flex items-center px-2 py-0.5 text-xs font-mono font-medium uppercase tracking-wider',
          variants[variant],
          className
        )
      )}
    >
      {children}
    </span>
  );
}