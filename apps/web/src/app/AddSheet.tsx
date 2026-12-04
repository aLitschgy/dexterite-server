// SPDX-License-Identifier: AGPL-3.0-only
// "Check off": by name now; photos from the gallery later (the camera is only in the app).
import { ChevronRight, ImageIcon, Search, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Sheet } from '../ui/Sheet.tsx';
import { SoonBadge } from '../ui/Soon.tsx';

export function AddSheet({
  isOpen,
  onOpenChange,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet isOpen={isOpen} onOpenChange={onOpenChange} title={t('add.title')}>
      {(close) => (
        <>
          <div
            className="add-option add-option--unavailable"
            aria-disabled="true"
            title={t('common.soonHint')}
          >
            <span className="add-option__icon add-option__icon--accent">
              <ImageIcon aria-hidden size={22} />
            </span>
            <span className="add-option__text">
              <span className="add-option__title">{t('add.photos')}</span>
              <span className="add-option__hint">{t('add.photosHint')}</span>
            </span>
            <SoonBadge />
          </div>
          <Link to="/search" className="add-option" onClick={close}>
            <span className="add-option__icon">
              <Search aria-hidden size={22} />
            </span>
            <span className="add-option__text">
              <span className="add-option__title">{t('add.byName')}</span>
              <span className="add-option__hint">{t('add.byNameHint')}</span>
            </span>
            <ChevronRight aria-hidden size={18} className="add-option__chevron" />
          </Link>
          <p className="add-note">
            <Sparkles aria-hidden size={14} />
            {t('add.note')}
          </p>
        </>
      )}
    </Sheet>
  );
}
