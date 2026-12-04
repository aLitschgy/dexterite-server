// SPDX-License-Identifier: AGPL-3.0-only
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components';
import { Link, type LinkProps } from 'react-router';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

interface Common {
  variant?: ButtonVariant;
  icon?: LucideIcon;
  size?: 'md' | 'sm';
  wide?: boolean;
  children?: ReactNode;
}

function classes(variant: ButtonVariant, size: 'md' | 'sm', wide: boolean, extra?: string): string {
  return ['btn', `btn--${variant}`, `btn--${size}`, wide ? 'btn--wide' : '', extra ?? '']
    .filter(Boolean)
    .join(' ');
}

export function Button({
  variant = 'primary',
  icon: Icon,
  size = 'md',
  wide = false,
  children,
  className,
  ...props
}: Common & Omit<AriaButtonProps, 'children' | 'className'> & { className?: string }) {
  return (
    <AriaButton className={classes(variant, size, wide, className)} {...props}>
      {Icon && <Icon aria-hidden size={size === 'sm' ? 16 : 18} />}
      {children}
    </AriaButton>
  );
}

export function LinkButton({
  variant = 'primary',
  icon: Icon,
  size = 'md',
  wide = false,
  children,
  className,
  ...props
}: Common & Omit<LinkProps, 'children' | 'className'> & { className?: string }) {
  return (
    <Link className={classes(variant, size, wide, className)} {...props}>
      {Icon && <Icon aria-hidden size={size === 'sm' ? 16 : 18} />}
      {children}
    </Link>
  );
}

export function IconButton({
  icon: Icon,
  label,
  className,
  ...props
}: { icon: LucideIcon; label: string; className?: string } & Omit<
  AriaButtonProps,
  'children' | 'className' | 'aria-label'
>) {
  return (
    <AriaButton aria-label={label} className={['icon-btn', className ?? ''].join(' ')} {...props}>
      <Icon aria-hidden size={20} />
    </AriaButton>
  );
}
