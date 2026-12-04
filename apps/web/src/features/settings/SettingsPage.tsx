// SPDX-License-Identifier: AGPL-3.0-only
import {
  PASSWORD_MIN_LENGTH,
  PHOTO_LICENSES,
  type PhotoLicense,
  passwordIssues,
} from '@dexterite/domain';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Globe,
  Info,
  Languages,
  Lock,
  LogOut,
  type LucideIcon,
  Monitor,
  Moon,
  Shield,
  Sun,
  SunMoon,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { type ReactNode, type SyntheticEvent, useState } from 'react';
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
import {
  useAccount,
  useChangePassword,
  useDeleteAccount,
  useInstance,
  useLogOut,
  useUpdateSettings,
} from '../../api/hooks.ts';
import { languageName, UI_LANGUAGES } from '../../i18n/i18n.ts';
import { errorMessage, fieldErrors } from '../../lib/errors.ts';
import { useExportAccount } from '../../lib/exportAccount.ts';
import { THEME_PREFERENCES, type ThemePreference } from '../../theme/theme.ts';
import { useTheme } from '../../theme/ThemeProvider.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/Field.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { serverHost } from '../../lib/server.ts';

export const SOURCE_URL = 'https://github.com/aLitschgy/dexterite-server';
const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon } as const;

/** A settings row whose value is chosen in a list. */
function RowSelect<K extends string>({
  icon: Icon,
  label,
  value,
  options,
  onChange,
}: {
  icon: LucideIcon;
  label: string;
  value: K;
  options: readonly { id: K; label: string }[];
  onChange: (value: K) => void;
}) {
  return (
    <Select
      className="settings-row settings-row--select"
      value={value}
      onChange={(key) => {
        if (key !== null) onChange(key as K);
      }}
    >
      <Label className="settings-row__label">
        <Icon aria-hidden size={18} />
        {label}
      </Label>
      <AriaButton className="settings-row__select">
        <SelectValue />
        <ChevronDown aria-hidden size={16} />
      </AriaButton>
      <Popover className="menu-popover select__popover" placement="bottom end">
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

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-group">
      <h2 className="settings-group__title">{title}</h2>
      <div className="settings-group__body">{children}</div>
    </section>
  );
}

/** A row that opens something: icon, label and a chevron. */
function ActionRow({
  icon: Icon,
  label,
  onPress,
  to,
  danger = false,
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  onPress?: () => void;
  to?: string;
  danger?: boolean;
  disabled?: boolean;
}) {
  const className = ['settings-row', 'settings-row--action', danger ? 'settings-row--danger' : '']
    .filter(Boolean)
    .join(' ');
  const content = (
    <>
      <span className="settings-row__label">
        <Icon aria-hidden size={18} />
        {label}
      </span>
      <ChevronRight aria-hidden size={18} className="settings-row__chevron" />
    </>
  );
  return to !== undefined ? (
    <Link to={to} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" className={className} onClick={onPress} disabled={disabled}>
      {content}
    </button>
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
  const account = useAccount();
  const instance = useInstance();
  const update = useUpdateSettings();
  const logOut = useLogOut();
  const navigate = useNavigate();
  const { preference, setPreference } = useTheme();
  const { exporting, exportData } = useExportAccount();
  const [sheet, setSheet] = useState<'password' | 'delete' | null>(null);
  const user = account.data;
  if (!user) return null;

  const languages = UI_LANGUAGES.filter((code) => instance.data?.languages.includes(code) ?? true);
  const languageOptions = [
    { id: 'auto', label: t('settings.languageAuto') },
    ...languages.map((code) => ({ id: code, label: languageName(code) })),
  ];
  const status = instance.isError
    ? t('common.networkError')
    : instance.isSuccess
      ? t('server.connected')
      : t('common.loading');
  const serverInfo = [
    instance.data?.name,
    instance.data && t('settings.appVersion', { version: instance.data.version }),
    status,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="settings">
      <h1>{t('settings.title')}</h1>
      <div className="settings__columns">
        <div className="settings__column">
          <SettingsGroup title={t('settings.appearance')}>
            <div className="settings-row">
              <span className="settings-row__label" id="theme-label">
                <SunMoon aria-hidden size={18} />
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
          </SettingsGroup>

          <SettingsGroup title={t('settings.preferences')}>
            <RowSelect
              icon={Languages}
              label={t('settings.language')}
              value={user.locale ?? 'auto'}
              options={languageOptions}
              onChange={(value) => {
                update.mutate({ locale: value === 'auto' ? null : value });
              }}
            />
            <RowSelect<PhotoLicense>
              icon={Info}
              label={t('settings.photoLicense')}
              value={user.defaultPhotoLicense}
              options={PHOTO_LICENSES.map((id) => ({ id, label: t(`settings.licenses.${id}`) }))}
              onChange={(value) => {
                update.mutate({ defaultPhotoLicense: value });
              }}
            />
          </SettingsGroup>

          <SettingsGroup title={t('settings.server')}>
            <div className="settings-row settings-row--server">
              <span className="settings-row__label">
                <Globe aria-hidden size={18} />
                {t('server.label')}
              </span>
              <span className="settings-row__value">{serverHost()}</span>
              <p className="settings-row__info">
                {serverInfo}
                {' · '}
                <a href={SOURCE_URL} target="_blank" rel="noreferrer">
                  {t('settings.source')}
                </a>
              </p>
            </div>
          </SettingsGroup>
        </div>

        <div className="settings__column">
          <SettingsGroup title={t('settings.account')}>
            <div className="settings-row">
              <span className="settings-row__label">
                <UserIcon aria-hidden size={18} />
                {t('settings.email')}
              </span>
              <span className="settings-row__value">{user.email}</span>
            </div>
            <ActionRow
              icon={Lock}
              label={t('settings.changePassword')}
              onPress={() => {
                setSheet('password');
              }}
            />
            <ActionRow
              icon={Download}
              label={t('settings.export')}
              onPress={() => void exportData()}
              disabled={exporting}
            />
            <ActionRow icon={Info} label={t('settings.credits')} to="/credits" />
            <ActionRow
              icon={LogOut}
              label={t('profile.logOut')}
              onPress={() => {
                logOut.mutate(undefined, {
                  onSettled: () => {
                    void navigate('/login', { replace: true });
                  },
                });
              }}
            />
            <ActionRow
              icon={Trash2}
              label={t('settings.delete')}
              danger
              onPress={() => {
                setSheet('delete');
              }}
            />
          </SettingsGroup>

          {user.role === 'admin' && (
            <SettingsGroup title={t('settings.administration')}>
              <ActionRow icon={Shield} label={t('settings.manageServer')} to="/admin" />
            </SettingsGroup>
          )}
        </div>
      </div>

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
