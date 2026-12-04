// SPDX-License-Identifier: AGPL-3.0-only
// Dialogs of the invitation links: create one (then copy it), and revoke one.
import {
  INVITATION_MAX_USES,
  INVITATION_NOTE_MAX_LENGTH,
  INVITATION_VALIDITY_PRESETS,
  type Invitation,
} from '@dexterite/domain';
import { Clock, Copy, Info, Link2, ShieldAlert, Users } from 'lucide-react';
import { type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
  Form,
  Group,
  Input,
  Label,
  NumberField,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components';
import { useCreateInvitation, useRevokeInvitation } from '../../api/hooks.ts';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { errorMessage, fieldErrors } from '../../lib/errors.ts';
import { formatDateTime, fromLocalInput, toLocalInput } from '../../lib/format.ts';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/Field.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { useToast } from '../../ui/Toast.tsx';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_USES = 10;

type Validity = `${(typeof INVITATION_VALIDITY_PRESETS)[number]}` | 'custom';

/** The link to share: the sign-up page of this server. */
export function invitationUrl(token: string): string {
  return `${window.location.origin}/invite/${token}`;
}

/** Copies the link of an invitation and says so. */
export function useCopyInvitation(): (invitation: Pick<Invitation, 'token'>) => void {
  const { t } = useTranslation();
  const toast = useToast();
  return (invitation) => {
    navigator.clipboard.writeText(invitationUrl(invitation.token)).then(
      () => {
        toast(t('admin.invitations.copied'));
      },
      () => {
        toast(t('admin.invitations.copyFailed'));
      },
    );
  };
}

function expiryOf(validity: Validity, custom: string, now: number): string | null {
  if (validity === 'custom') return fromLocalInput(custom);
  return new Date(now + Number(validity) * DAY_MS).toISOString();
}

function NewInvitationForm({
  onCreated,
  onCancel,
}: {
  onCreated: (invitation: Invitation) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const create = useCreateInvitation();
  const [now] = useState(() => Date.now());
  const [uses, setUses] = useState(DEFAULT_USES);
  const [validity, setValidity] = useState<Validity>('7');
  const [custom, setCustom] = useState(() => toLocalInput(new Date(now + 14 * DAY_MS)));
  const [note, setNote] = useState('');
  const expiresAt = expiryOf(validity, custom, now);

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (expiresAt === null) return;
    create.mutate(
      { maxUses: uses, expiresAt, note: note.trim() === '' ? null : note.trim() },
      { onSuccess: onCreated },
    );
  };

  const expiryErrors = fieldErrors(t, create.error, '/expiresAt', 'admin.invitations.errors');
  const formError =
    create.error && expiryErrors.length === 0
      ? errorMessage(t, create.error, 'admin.invitations.errors')
      : null;

  return (
    <Form className="form" onSubmit={submit}>
      <p className="muted">{t('admin.invitations.newIntro', { host: window.location.host })}</p>
      {formError !== null && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
      <NumberField
        className="field"
        value={uses}
        onChange={(value) => {
          setUses(Number.isNaN(value) ? 1 : value);
        }}
        minValue={1}
        maxValue={INVITATION_MAX_USES}
        step={1}
        formatOptions={{ maximumFractionDigits: 0 }}
      >
        <Label className="field__label">{t('admin.invitations.uses')}</Label>
        <div className="stepper-row">
          <Group className="stepper">
            <AriaButton slot="decrement" className="stepper__button">
              −
            </AriaButton>
            <Input className="stepper__input" />
            <AriaButton slot="increment" className="stepper__button">
              +
            </AriaButton>
          </Group>
          <span className="muted">{t('admin.invitations.usesHint', { count: uses })}</span>
        </div>
      </NumberField>

      <div className="field">
        <span className="field__label" id="invitation-validity">
          {t('admin.invitations.validity')}
        </span>
        <ToggleButtonGroup
          className="chips chips--wrap"
          aria-labelledby="invitation-validity"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[validity]}
          onSelectionChange={(keys) => {
            const [key] = [...keys];
            if (typeof key === 'string') setValidity(key as Validity);
          }}
        >
          {INVITATION_VALIDITY_PRESETS.map((days) => (
            <ToggleButton key={days} id={String(days)} className="chip">
              {t('admin.invitations.days', { count: days })}
            </ToggleButton>
          ))}
          <ToggleButton id="custom" className="chip">
            {t('admin.invitations.customDate')}
          </ToggleButton>
        </ToggleButtonGroup>
        {validity === 'custom' && (
          <TextField
            label={t('admin.invitations.expiresAt')}
            type="datetime-local"
            value={custom}
            onChange={setCustom}
            isRequired
            errors={expiryErrors}
          />
        )}
        {expiresAt !== null && (validity !== 'custom' || expiryErrors.length === 0) && (
          <span className="field__hint invitation-expiry">
            <Clock aria-hidden size={14} />
            {t('admin.invitations.expiresOn', { date: formatDateTime(expiresAt, language) })}
          </span>
        )}
      </div>

      <TextField
        label={`${t('admin.invitations.note')} (${t('common.optional')})`}
        value={note}
        onChange={setNote}
        maxLength={INVITATION_NOTE_MAX_LENGTH}
        hint={t('admin.invitations.noteHint')}
      />

      <div className="form-actions">
        <Button variant="secondary" onPress={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" icon={Link2} isPending={create.isPending}>
          {t('admin.invitations.create')}
        </Button>
      </div>
    </Form>
  );
}

function InvitationCreated({
  invitation,
  onAnother,
  onDone,
}: {
  invitation: Invitation;
  onAnother: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const copy = useCopyInvitation();
  return (
    <div className="form">
      <p className="muted">{t('admin.invitations.readyIntro')}</p>
      <div className="invitation-link">
        <input
          className="invitation-link__url"
          readOnly
          value={invitationUrl(invitation.token)}
          aria-label={t('admin.invitations.link')}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
        />
        <Button
          size="sm"
          icon={Copy}
          onPress={() => {
            copy(invitation);
          }}
        >
          {t('admin.invitations.copy')}
        </Button>
      </div>
      <ul className="invitation-facts">
        <li>
          <Users aria-hidden size={16} />
          {t('admin.invitations.signUps', { count: invitation.maxUses })}
        </li>
        <li>
          <Clock aria-hidden size={16} />
          {t('admin.invitations.until', { date: formatDateTime(invitation.expiresAt, language) })}
        </li>
        {invitation.note !== null && (
          <li>
            <Info aria-hidden size={16} />
            {t('admin.invitations.noteValue', { note: invitation.note })}
          </li>
        )}
      </ul>
      <p className="invitation-warning">
        <ShieldAlert aria-hidden size={16} />
        {t('admin.invitations.warning')}
      </p>
      <div className="form-actions">
        <Button variant="secondary" onPress={onAnother}>
          {t('admin.invitations.another')}
        </Button>
        <Button onPress={onDone}>{t('admin.invitations.done')}</Button>
      </div>
    </div>
  );
}

/** "Create invitation link", then "Invitation link ready" in the same dialog. */
export function NewInvitationSheet({
  isOpen,
  onOpenChange,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [created, setCreated] = useState<Invitation | null>(null);
  // A new form each time: the key resets its state.
  const [round, setRound] = useState(0);
  const close = () => {
    onOpenChange(false);
    setCreated(null);
    setRound((value) => value + 1);
  };
  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (open) onOpenChange(true);
        else close();
      }}
      title={created ? t('admin.invitations.readyTitle') : t('admin.invitations.newTitle')}
    >
      {created ? (
        <InvitationCreated
          invitation={created}
          onAnother={() => {
            setCreated(null);
            setRound((value) => value + 1);
          }}
          onDone={close}
        />
      ) : (
        <NewInvitationForm key={round} onCreated={setCreated} onCancel={close} />
      )}
    </Sheet>
  );
}

export function RevokeInvitationSheet({
  invitation,
  onClose,
}: {
  invitation: Invitation | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const revoke = useRevokeInvitation();
  const close = () => {
    revoke.reset();
    onClose();
  };
  return (
    <Sheet
      isOpen={invitation !== null}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={t('admin.invitations.revokeTitle')}
    >
      <div className="form">
        <p className="muted">{t('admin.invitations.revokeBody')}</p>
        {revoke.error && (
          <p className="form-error" role="alert">
            {errorMessage(t, revoke.error, 'admin.invitations.errors')}
          </p>
        )}
        <div className="form-actions">
          <Button variant="secondary" onPress={close}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            isPending={revoke.isPending}
            onPress={() => {
              if (!invitation) return;
              revoke.mutate(invitation.id, {
                onSuccess: () => {
                  toast(t('admin.invitations.revoked'));
                  close();
                },
              });
            }}
          >
            {t('admin.invitations.revoke')}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
