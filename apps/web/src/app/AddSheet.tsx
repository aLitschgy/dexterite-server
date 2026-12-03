// SPDX-License-Identifier: AGPL-3.0-only
// "Add": check off by name now; photos from the gallery later; the camera only in the app.
import { Camera, Images, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Sheet } from '../ui/Sheet.tsx';
import { UnavailableOption } from '../ui/Soon.tsx';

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
          <Link to="/search" className="option" onClick={close}>
            <span className="option__icon">
              <Search aria-hidden size={20} />
            </span>
            <span className="option__text">
              <span className="option__title">{t('add.byName')}</span>
              <span className="option__hint">{t('add.byNameHint')}</span>
            </span>
          </Link>
          <UnavailableOption icon={Images} title={t('add.photos')} hint={t('add.photosHint')} />
          <div className="option option--unavailable" aria-disabled="true">
            <span className="option__icon">
              <Camera aria-hidden size={20} />
            </span>
            <span className="option__text">
              <span className="option__title">{t('add.camera')}</span>
              <span className="option__hint">{t('add.cameraHint')}</span>
            </span>
          </div>
        </>
      )}
    </Sheet>
  );
}
