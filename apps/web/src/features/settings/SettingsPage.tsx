// SPDX-License-Identifier: AGPL-3.0-only
import {
  PASSWORD_MIN_LENGTH,
  PHOTO_LICENSES,
  type PhotoLicense,
  passwordIssues,
} from '@dexterite/domain';
import {
  ChevronDown,
  Download,
  ExternalLink,
  Info,
  KeyRound,
  Monitor,
  Moon,
  Sun,
  Trash2,
} from 'lucide-react';
import { type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
  Form,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components';
import { Link, useNavigate } from 'react-router';
import { api } from '../../api/endpoints.ts';
import {
  useAccount,
  useChangePassword,
  useDeleteAccount,
  useInstance,
  useUpdateSettings,
} from '../../api/hooks.ts';
import { UI_LANGUAGES } from '../../i18n/i18n.ts';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { errorMessage, fieldErrors } from '../../lib/errors.ts';
import { THEME_PREFERENCES, type ThemePreference } from '../../theme/theme.ts';
import { useTheme } from '../../theme/ThemeProvider.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/Field.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { ServerChip } from '../auth/ServerChip.tsx';

export const SOURCE_URL = 'https://github.com/aLitschgy/dexterite-server';
const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon } as const;

/** The name of a language in that language ("français"), capitalised. */
function languageName(code: string): string {
  const name = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code;
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
}

function SelectField<K extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: K;
  options: readonly { id: K; label: string }[];
  onChange: (value: K) => void;
}) {
  return (
    <Select
      className="field select"
      value={value}
      onChange={(key) => {
        if (key !== null) onChange(key as K);
      }}
    >
      <Label className="field__label">{label}</Label>
      <AriaButton className="field__input select__button">
        <SelectValue />
        <ChevronDown aria-hidden size={16} />
      </AriaButton>
      {hint !== undefined && <span className="field__hint">{hint}</span>}
      <Popover className="menu-popover select__popover">
        <ListBox className="menu" items={options}>
          {(option) => (
            <ListBoxItem id={option.id} className="menu__item">
              {option.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  );
}

function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="settings-group">
      <h2 className="settings-group__title">{title}</h2>
      <div className="settings-group__body">{children}</div>
    </section>
  );
}

function PasswordSheet({
  isOpen,
  onOpenChange,
  email,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const change = useChangePassword();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [localIssue, setLocalIssue] = useState<string | null>(null);

  const onSubmit = (event: SyntheticEvent, close: () => void) => {
    event.preventDefault();
    const issue = passwordIssues(newPassword, email)[0];
    setLocalIssue(issue?.code ?? null);
    if (issue) return;
    change.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          toast(t('settings.passwordChanged'));
          setCurrent('');
          setNew('');
          close();
        },
      },
    );
  };
  const currentErrors = fieldErrors(t, change.error, '/currentPassword', 'settings.errors');
  const newErrors =
    localIssue !== null
      ? [t(`auth.errors.${localIssue}`, { count: PASSWORD_MIN_LENGTH })]
      : fieldErrors(t, change.error, '/newPassword', 'auth.errors', { count: PASSWORD_MIN_LENGTH });
  const formError =
    change.error && currentErrors.length === 0 && newErrors.length === 0
      ? errorMessage(t, change.error, 'auth.errors')
      : null;

  return (
    <Sheet isOpen={isOpen} onOpenChange={onOpenChange} title={t('settings.changePassword')}>
      {(close) => (
        <Form
          className="form"
          onSubmit={(event) => {
            onSubmit(event, close);
          }}
        >
          {formError !== null && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}
          <TextField
            label={t('settings.currentPassword')}
            type="password"
            autoComplete="current-password"
            isRequired
            value={currentPassword}
            onChange={setCurrent}
            errors={currentErrors}
          />
          <TextField
            label={t('settings.newPassword')}
            type="password"
            autoComplete="new-password"
            isRequired
            value={newPassword}
            onChange={setNew}
            hint={t('auth.passwordHint', { count: PASSWORD_MIN_LENGTH })}
            errors={newErrors}
          />
          <div className="form-actions">
            <Button variant="ghost" onPress={close}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" isPending={change.isPending}>
              {t('common.save')}
            </Button>
          </div>
        </Form>
      )}
    </Sheet>
  );
}

function DeleteSheet({
  isOpen,
  onOpenChange,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const remove = useDeleteAccount();
  const [password, setPassword] = useState('');
  const errors = fieldErrors(t, remove.error, '/password', 'settings.errors');
  const formError =
    remove.error && errors.length === 0 ? errorMessage(t, remove.error, 'auth.errors') : null;
  return (
    <Sheet isOpen={isOpen} onOpenChange={onOpenChange} title={t('settings.delete')}>
      {(close) => (
        <Form
          className="form"
          onSubmit={(event) => {
            event.preventDefault();
            remove.mutate(password, {
              onSuccess: () => {
                void navigate('/login', { replace: true });
              },
            });
          }}
        >
          <p className="muted">{t('settings.deleteHint')}</p>
          {formError !== null && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}
          <TextField
            label={t('settings.deleteConfirm')}
            type="password"
            autoComplete="current-password"
            isRequired
            value={password}
            onChange={setPassword}
            errors={errors}
          />
          <div className="form-actions">
            <Button variant="ghost" onPress={close}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="danger" isPending={remove.isPending}>
              {t('settings.deleteButton')}
            </Button>
          </div>
        </Form>
      )}
    </Sheet>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const account = useAccount();
  const instance = useInstance();
  const update = useUpdateSettings();
  const { preference, setPreference } = useTheme();
  const [sheet, setSheet] = useState<'password' | 'delete' | null>(null);
  const [exporting, setExporting] = useState(false);
  const user = account.data;
  if (!user) return null;

  const languages = UI_LANGUAGES.filter((code) => instance.data?.languages.includes(code) ?? true);
  const languageOptions = [
    { id: 'auto', label: t('settings.languageAuto') },
    ...languages.map((code) => ({ id: code, label: languageName(code) })),
  ];

  const exportData = async () => {
    setExporting(true);
    try {
      const data = await api.exportAccount(language);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dexterite-export-${data.exportedAt.slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="settings">
      <div className="page-header">
        <h1>{t('settings.title')}</h1>
      </div>

      <SettingsGroup title={t('settings.appearance')}>
        <div className="settings-row">
          <span className="settings-row__label" id="theme-label">
            {t('settings.theme')}
          </span>
          <ToggleButtonGroup
            className="segmented"
            aria-labelledby="theme-label"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[preference]}
            onSelectionChange={(keys) => {
              const [key] = [...keys];
              if (typeof key === 'string') setPreference(key as ThemePreference);
            }}
          >
            {THEME_PREFERENCES.map((p) => {
              const Icon = THEME_ICONS[p];
              return (
                <ToggleButton key={p} id={p} className="segmented__item">
                  <Icon aria-hidden size={16} />
                  {t(`settings.themes.${p}`)}
                </ToggleButton>
              );
            })}
          </ToggleButtonGroup>
        </div>
        <div className="settings-row">
          <SelectField
            label={t('settings.language')}
            hint={t('settings.languageHint')}
            value={user.locale ?? 'auto'}
            options={languageOptions}
            onChange={(value) => {
              update.mutate({ locale: value === 'auto' ? null : value });
            }}
          />
        </div>
      </SettingsGroup>

      <SettingsGroup title={t('settings.observations')}>
        <div className="settings-row">
          <SelectField<PhotoLicense>
            label={t('settings.photoLicense')}
            hint={t('settings.photoLicenseHint')}
            value={user.defaultPhotoLicense}
            options={PHOTO_LICENSES.map((id) => ({ id, label: t(`settings.licenses.${id}`) }))}
            onChange={(value) => {
              update.mutate({ defaultPhotoLicense: value });
            }}
          />
        </div>
      </SettingsGroup>

      <SettingsGroup title={t('settings.server')}>
        <div className="settings-row">
          <ServerChip />
        </div>
        <p className="faint settings-row">{t('server.changeHint')}</p>
      </SettingsGroup>

      <SettingsGroup title={t('settings.account')}>
        <div className="settings-row">
          <span className="settings-row__label">{t('settings.email')}</span>
          <span className="settings-row__value">{user.email}</span>
        </div>
        <button
          type="button"
          className="settings-row settings-row--action"
          onClick={() => {
            setSheet('password');
          }}
        >
          <KeyRound aria-hidden size={18} />
          {t('settings.changePassword')}
        </button>
        <button
          type="button"
          className="settings-row settings-row--action"
          onClick={() => void exportData()}
          disabled={exporting}
        >
          <Download aria-hidden size={18} />
          <span className="settings-row__stack">
            {t('settings.export')}
            <span className="faint">{t('settings.exportHint')}</span>
          </span>
        </button>
        <button
          type="button"
          className="settings-row settings-row--action settings-row--danger"
          onClick={() => {
            setSheet('delete');
          }}
        >
          <Trash2 aria-hidden size={18} />
          {t('settings.delete')}
        </button>
      </SettingsGroup>

      <SettingsGroup title={t('settings.about')}>
        <Link to="/credits" className="settings-row settings-row--action">
          <Info aria-hidden size={18} />
          {t('settings.credits')}
        </Link>
        <a
          href={SOURCE_URL}
          className="settings-row settings-row--action"
          target="_blank"
          rel="noreferrer"
        >
          <ExternalLink aria-hidden size={18} />
          {t('settings.source')}
        </a>
      </SettingsGroup>

      <PasswordSheet
        isOpen={sheet === 'password'}
        onOpenChange={(open) => {
          setSheet(open ? 'password' : null);
        }}
        email={user.email}
      />
      <DeleteSheet
        isOpen={sheet === 'delete'}
        onOpenChange={(open) => {
          setSheet(open ? 'delete' : null);
        }}
      />
    </div>
  );
}
