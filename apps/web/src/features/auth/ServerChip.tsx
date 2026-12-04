// SPDX-License-Identifier: AGPL-3.0-only
// The server the app talks to. On the web it is always the server that serves the app, so it
// cannot be changed here: choosing a server belongs to the mobile app.
import { Server } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useInstance } from '../../api/hooks.ts';

export function serverHost(): string {
  return typeof location === 'undefined' ? '' : location.host;
}

export function ServerChip() {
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
    </div>
  );
}
