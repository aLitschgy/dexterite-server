// SPDX-License-Identifier: AGPL-3.0-only
// Features that are designed but not available yet: muted, not interactive, with a badge.
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function SoonBadge() {
  const { t } = useTranslation();
  return <span className="soon-badge">{t('common.soon')}</span>;
}

/** A disabled option row (menus, sheets, settings): icon, title, hint and the badge. */
export function UnavailableOption({
  icon: Icon,
  title,
  hint,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="option option--unavailable" aria-disabled="true" title={t('common.soonHint')}>
      <span className="option__icon">
        <Icon aria-hidden size={20} />
      </span>
      <span className="option__text">
        <span className="option__title">{title}</span>
        {hint !== undefined && <span className="option__hint">{hint}</span>}
      </span>
      <SoonBadge />
    </div>
  );
}
