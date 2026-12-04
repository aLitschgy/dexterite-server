// SPDX-License-Identifier: AGPL-3.0-only
// The logo: the "dexterite" icon on the accent colour, with or without the word mark.
import { useTranslation } from 'react-i18next';
import { DexteriteIcon } from '../ui/icons/DexteriteIcon.tsx';

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <span className="logo-mark" style={{ width: size, height: size }} aria-hidden>
      <DexteriteIcon size={Math.round(size * 0.75)} />
    </span>
  );
}

export function Logo({ size = 32, wordmark = true }: { size?: number; wordmark?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="logo">
      <LogoMark size={size} />
      {wordmark && <span className="logo__wordmark">{t('app.wordmark')}</span>}
    </span>
  );
}
