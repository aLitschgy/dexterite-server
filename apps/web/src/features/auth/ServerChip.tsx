// SPDX-License-Identifier: AGPL-3.0-only
// The server the app talks to. On the web it is the server that serves the app: changing it
// will come with the mobile app, so the action is shown but not available.
import { Server } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useInstance } from '../../api/hooks.ts';
import { SoonBadge } from '../../ui/Soon.tsx';

export function serverHost(): string {
  return typeof location === 'undefined' ? '' : location.host;
}

export function ServerChip({ showChange = true }: { showChange?: boolean }) {
  const { t } = useTranslation();
  const instance = useInstance();
  const status = instance.isError ? 'error' : instance.isSuccess ? 'connected' : 'checking';
  return (
    <div className="server-chip">
      <span className="server-chip__icon">
        <Server aria-hidden size={18} />
      </span>
      <span className="server-chip__text">
        <span className="server-chip__label">{t('server.label')}</span>
        <span className="server-chip__host">{serverHost()}</span>
      </span>
      <span className={`server-status server-status--${status}`}>
        <span className="server-status__dot" aria-hidden />
        {status === 'connected'
          ? t('server.connected')
          : status === 'error'
            ? t('common.networkError')
            : t('common.loading')}
      </span>
      {showChange && (
        <span className="server-chip__change" aria-disabled="true" title={t('server.changeHint')}>
          {t('server.change')} <SoonBadge />
        </span>
      )}
    </div>
  );
}
