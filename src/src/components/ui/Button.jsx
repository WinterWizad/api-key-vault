import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

const variants = {
  primary: 'bg-ink text-white hover:opacity-90',
  secondary: 'border border-ink text-ink hover:bg-ink hover:text-white',
  brand: 'bg-brand text-white hover:opacity-90',
  ghost: 'text-ink hover:bg-hairline',
  danger: 'bg-error text-white hover:opacity-90',
};

const sizes = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
  lg: 'px-6 py-3 text-base',
};

export default function Button({ 
  children, 
  variant = 'primary', 
  size = 'md', 
  className,
  disabled,
  ...props 
}) {
  return (
    <button
      className={twMerge(
        clsx(
          'inline-flex items-center justify-center font-medium transition-opacity focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed',
          variants[variant],
          sizes[size],
          className
        )
      )}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}