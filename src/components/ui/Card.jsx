import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export default function Card({ children, className, ...props }) {
  return (
    <div
      className={twMerge(
        clsx(
          'bg-white border border-hairline p-6 transition-shadow hover:shadow-sm',
          className
        )
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className }) {
  return (
    <div className={twMerge('mb-4', className)}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className }) {
  return (
    <h3 className={twMerge('text-lg font-medium text-ink', className)}>
      {children}
    </h3>
  );
}

export function CardContent({ children, className }) {
  return (
    <div className={twMerge('', className)}>
      {children}
    </div>
  );
}