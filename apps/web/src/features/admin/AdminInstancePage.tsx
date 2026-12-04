// SPDX-License-Identifier: AGPL-3.0-only
// Instance settings: identity, sessions, default language and the reverse geocoder. A setting
// fixed by an environment variable is shown read-only.
import {
  type InstanceSettings,
  type InstanceSettingsPatch,
  SESSION_DAYS_CHOICES,
} from '@dexterite/domain';
import { Lock } from 'lucide-react';
import { type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Form, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { useInstance, useInstanceSettings, useUpdateInstanceSettings } from '../../api/hooks.ts';
import { languageName, UI_LANGUAGES } from '../../i18n/i18n.ts';
import { errorMessage, fieldErrors } from '../../lib/errors.ts';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/Field.tsx';
import { Bone, SkeletonRegion } from '../../ui/Skeleton.tsx';
import { ErrorState } from '../../ui/States.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { AdminHeader } from './AdminShell.tsx';

interface Draft {
  name: string;
  contactEmail: string;
  sessionDays: number;
  defaultLanguage: string;
  geocoderUrl: string;
}

const draftOf = (settings: InstanceSettings): Draft => ({
  name: settings.name ?? '',
  contactEmail: settings.contactEmail ?? '',
  sessionDays: settings.sessionDays,
  defaultLanguage: settings.defaultLanguage,
  geocoderUrl: settings.geocoderUrl ?? '',
});

/** Only what changed, and nothing that an environment variable fixes. */
export function settingsPatch(settings: InstanceSettings, draft: Draft): InstanceSettingsPatch {
  const saved = draftOf(settings);
  const patch: InstanceSettingsPatch = {};
  if (draft.name.trim() !== saved.name) patch.name = draft.name.trim();
  if (draft.contactEmail.trim() !== saved.contactEmail) {
    patch.contactEmail = draft.contactEmail.trim();
  }
  if (draft.sessionDays !== saved.sessionDays && !settings.locked.sessionDays) {
    patch.sessionDays = draft.sessionDays;
  }
  if (draft.defaultLanguage !== saved.defaultLanguage) {
    patch.defaultLanguage = draft.defaultLanguage;
  }
  if (draft.geocoderUrl.trim() !== saved.geocoderUrl && !settings.locked.geocoderUrl) {
    patch.geocoderUrl = draft.geocoderUrl.trim();
  }
  return patch;
}

function LockedNote({ variable }: { variable: string }) {
  const { t } = useTranslation();
  return (
    <p className="locked-note">
      <Lock aria-hidden size={12} />
      {t('admin.instance.locked', { variable })}
    </p>
  );
}

function InstanceForm({ settings }: { settings: InstanceSettings }) {
  const { t } = useTranslation();
  const toast = useToast();
  const instance = useInstance();
  const update = useUpdateInstanceSettings();
  const [draft, setDraft] = useState(() => draftOf(settings));
  const patch = settingsPatch(settings, draft);
  const dirty = Object.keys(patch).length > 0;
  const set =
    <K extends keyof Draft>(key: K) =>
    (value: Draft[K]) => {
      setDraft((current) => ({ ...current, [key]: value }));
    };
  const languages = UI_LANGUAGES.filter((code) => instance.data?.languages.includes(code) ?? true);
  const sessionChoices = SESSION_DAYS_CHOICES.includes(settings.sessionDays as 7 | 30 | 90)
    ? SESSION_DAYS_CHOICES
    : [...SESSION_DAYS_CHOICES, settings.sessionDays].sort((a, b) => a - b);

  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (!dirty) return;
    update.mutate(patch, {
      onSuccess: (saved) => {
        setDraft(draftOf(saved));
        toast(t('common.saved'));
      },
    });
  };
  const errors = (path: string) => fieldErrors(t, update.error, path, 'admin.instance.errors');
  const known = ['/name', '/contactEmail', '/geocoderUrl', '/sessionDays', '/defaultLanguage'];
  const formError =
    update.error && known.every((path) => errors(path).length === 0)
      ? errorMessage(t, update.error, 'admin.instance.errors')
      : null;

  return (
    <Form className="admin-instance" onSubmit={onSubmit}>
      {formError !== null && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
      <div className="admin-cards admin-cards--two">
        <div className="admin-instance__column">
          <section className="admin-card">
            <h2 className="section-label">{t('admin.instance.identity')}</h2>
            <TextField
              label={t('admin.instance.name')}
              value={draft.name}
              onChange={set('name')}
              maxLength={80}
              hint={t('admin.instance.nameHint')}
              errors={errors('/name')}
            />
            <TextField
              label={t('admin.instance.contactEmail')}
              type="email"
              value={draft.contactEmail}
              onChange={set('contactEmail')}
              errors={errors('/contactEmail')}
            />
          </section>
          <section className="admin-card">
            <h2 className="section-label">{t('admin.instance.placeNames')}</h2>
            <TextField
              label={t('admin.instance.geocoder')}
              type="url"
              placeholder="https://photon.example.org"
              value={draft.geocoderUrl}
              onChange={set('geocoderUrl')}
              isReadOnly={settings.locked.geocoderUrl}
              hint={t('admin.instance.geocoderHint')}
              errors={errors('/geocoderUrl')}
            />
            {settings.locked.geocoderUrl && <LockedNote variable="DEXTERITE_GEOCODER_URL" />}
          </section>
        </div>
        <section className="admin-card">
          <h2 className="section-label">{t('admin.instance.access')}</h2>
          <div className="admin-instance__choice">
            <h3 className="admin-instance__label" id="sessions-label">
              {t('admin.instance.sessions')}
            </h3>
            <ToggleButtonGroup
              className="chips chips--wrap"
              aria-labelledby="sessions-label"
              selectionMode="single"
              disallowEmptySelection
              isDisabled={settings.locked.sessionDays}
              selectedKeys={[String(draft.sessionDays)]}
              onSelectionChange={(keys) => {
                const [key] = [...keys];
                if (key !== undefined) set('sessionDays')(Number(key));
              }}
            >
              {sessionChoices.map((days) => (
                <ToggleButton key={days} id={String(days)} className="chip">
                  {t('admin.instance.days', { count: days })}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            {settings.locked.sessionDays && <LockedNote variable="DEXTERITE_SESSION_DAYS" />}
          </div>
          <div className="admin-instance__choice">
            <h3 className="admin-instance__label" id="language-label">
              {t('admin.instance.defaultLanguage')}
            </h3>
            <ToggleButtonGroup
              className="chips chips--wrap"
              aria-labelledby="language-label"
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[draft.defaultLanguage]}
              onSelectionChange={(keys) => {
                const [key] = [...keys];
                if (typeof key === 'string') set('defaultLanguage')(key);
              }}
            >
              {languages.map((code) => (
                <ToggleButton key={code} id={code} className="chip" lang={code}>
                  {languageName(code)}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <p className="field__hint">{t('admin.instance.defaultLanguageHint')}</p>
          </div>
        </section>
      </div>
      <div className="admin-instance__actions">
        <Button
          variant="outline"
          isDisabled={!dirty || update.isPending}
          onPress={() => {
            setDraft(draftOf(settings));
            update.reset();
          }}
        >
          {t('common.cancel')}
        </Button>
        <Button type="submit" isDisabled={!dirty} isPending={update.isPending}>
          {t('admin.instance.save')}
        </Button>
      </div>
    </Form>
  );
}

export function AdminInstancePage() {
  const { t } = useTranslation();
  const settings = useInstanceSettings();
  return (
    <div className="admin-page">
      <AdminHeader title={t('admin.sections.instance')} subtitle={t('admin.instance.subtitle')} />
      {settings.isPending ? (
        <SkeletonRegion className="admin-cards admin-cards--two">
          <Bone height={240} radius="var(--radius-xl)" />
          <Bone height={240} radius="var(--radius-xl)" />
        </SkeletonRegion>
      ) : settings.isError ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <InstanceForm settings={settings.data} />
      )}
    </div>
  );
}
