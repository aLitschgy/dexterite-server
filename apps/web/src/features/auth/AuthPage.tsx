// SPDX-License-Identifier: AGPL-3.0-only
// Log-in, first-launch setup, and sign-up with an invitation link.
import { PASSWORD_MIN_LENGTH, passwordIssues, type User } from '@dexterite/domain';
import type { UseMutationResult } from '@tanstack/react-query';
import { Ban, Globe, Info, Link2, Shield, Sparkles } from 'lucide-react';
import { type ReactNode, type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Form } from 'react-aria-components';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client.ts';
import {
  useInstance,
  useInvitationPreview,
  useLogIn,
  useSetUp,
  useSignUp,
} from '../../api/hooks.ts';
import { Logo } from '../../app/Logo.tsx';
import { languageName, UI_LANGUAGES } from '../../i18n/i18n.ts';
import { useChooseLanguage, useLanguage } from '../../i18n/LanguageProvider.tsx';
import { errorMessage } from '../../lib/errors.ts';
import { formatDate } from '../../lib/format.ts';
import { Button, LinkButton } from '../../ui/Button.tsx';
import { TextField } from '../../ui/Field.tsx';
import { Bone, SkeletonRegion } from '../../ui/Skeleton.tsx';
import { GROUP_ICONS, groupColor } from '../../ui/GroupIcon.tsx';
import { ErrorState } from '../../ui/States.tsx';
import { serverHost } from '../../lib/server.ts';

/** "Credits · English · Français" under the card. */
export function AuthFooter() {
  const { t } = useTranslation();
  const language = useLanguage();
  const instance = useInstance();
  const choose = useChooseLanguage();
  const languages = UI_LANGUAGES.filter((code) => instance.data?.languages.includes(code) ?? true);
  return (
    <footer className="auth__footer">
      <Link to="/credits">{t('settings.credits')}</Link>
      {languages.length > 1 && (
        <span className="auth__languages" role="group" aria-label={t('settings.language')}>
          {languages.map((code, index) => (
            <span key={code}>
              {index > 0 && ' · '}
              <button
                type="button"
                lang={code}
                aria-pressed={code === language}
                className="auth__language"
                onClick={() => {
                  choose(code);
                }}
              >
                {languageName(code)}
              </button>
            </span>
          ))}
        </span>
      )}
    </footer>
  );
}

/** A stylised map with a few markers, behind the tagline (desktop only). */
function Showcase() {
  const { t } = useTranslation();
  return (
    <div className="auth__aside" aria-hidden>
      <svg className="auth__map" viewBox="0 0 720 1024" preserveAspectRatio="xMidYMid slice">
        <rect width="720" height="1024" className="auth__map-land" />
        <rect x="60" y="120" width="300" height="240" rx="48" className="auth__map-park" />
        <rect x="430" y="620" width="260" height="300" rx="60" className="auth__map-park" />
        <path d="M-20 300 L740 420" className="auth__map-road auth__map-road--wide" />
        <path d="M380 -20 L520 1040" className="auth__map-road" />
        <path d="M-20 760 L740 520" className="auth__map-road" />
        <path d="M100 1040 L300 0" className="auth__map-road auth__map-road--thin" />
      </svg>
      {(
        [
          ['birds', 18, 22],
          ['insects', 64, 18],
          ['mammals', 30, 52],
          ['amphibians', 72, 46],
          ['birds', 56, 70],
          ['reptiles', 22, 78],
        ] as const
      ).map(([group, x, y], index) => {
        const Icon = GROUP_ICONS[group];
        return (
          <span
            key={index}
            className="auth__marker"
            style={{
              left: `${String(x)}%`,
              top: `${String(y)}%`,
              ['--group-color' as string]: groupColor(group),
            }}
          >
            <Icon size={16} />
          </span>
        );
      })}
      <div className="auth__showcase">
        <p className="auth__headline">
          {t('auth.headline1')} <span>{t('auth.headline2')}</span>
        </p>
        <p className="auth__tagline">{t('app.tagline')}</p>
      </div>
    </div>
  );
}

/** The two-column page around the login, setup and sign-up cards. */
function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <Showcase />
      <div className="auth__main">
        <div className="auth__card">
          <Logo />
          {children}
        </div>
        <AuthFooter />
      </div>
    </div>
  );
}

/** The instance, as on the login card: "Name · host". */
function InstanceChip() {
  const instance = useInstance();
  const name = instance.data?.name;
  return (
    <span className="instance-chip">
      <Globe aria-hidden size={14} />
      {name ? `${name} · ${serverHost()}` : serverHost()}
    </span>
  );
}

type Credentials = { email: string; password: string };

/** Email and password, checked here first when the password is a new one. */
function CredentialsForm({
  mutation,
  newPassword,
  submitLabel,
  submitIcon,
  onSubmit,
}: {
  mutation: Pick<UseMutationResult<User, Error, never>, 'error' | 'isPending'>;
  newPassword: boolean;
  submitLabel: string;
  submitIcon?: typeof Shield;
  onSubmit: (credentials: Credentials) => void;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localIssue, setLocalIssue] = useState<string | null>(null);

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    setLocalIssue(null);
    if (newPassword) {
      const issue = passwordIssues(password, email)[0];
      if (issue) {
        setLocalIssue(issue.code);
        return;
      }
    }
    onSubmit({ email, password });
  };

  const error = mutation.error;
  const emailErrors =
    error instanceof ApiError && error.issueCodes('/email').length > 0
      ? [t(error.code === 'emailTaken' ? 'auth.errors.emailTaken' : 'auth.errors.email')]
      : [];
  const passwordCode =
    localIssue ?? (error instanceof ApiError ? (error.issueCodes('/password')[0] ?? null) : null);
  const passwordErrors =
    passwordCode !== null
      ? [
          t(`auth.errors.${passwordCode}`, {
            count: PASSWORD_MIN_LENGTH,
            defaultValue: t('common.error'),
          }),
        ]
      : [];
  const formError =
    error && emailErrors.length === 0 && passwordErrors.length === 0
      ? errorMessage(t, error, 'auth.errors')
      : null;

  return (
    <Form className="form" onSubmit={submit} validationBehavior="aria">
      {formError !== null && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
      <TextField
        label={t('auth.email')}
        type="email"
        name="email"
        autoComplete="email"
        isRequired
        value={email}
        onChange={setEmail}
        errors={emailErrors}
        {...(newPassword ? { hint: t('auth.emailHint') } : {})}
      />
      <TextField
        label={t('auth.password')}
        type="password"
        name="password"
        autoComplete={newPassword ? 'new-password' : 'current-password'}
        isRequired
        value={password}
        onChange={setPassword}
        errors={passwordErrors}
        {...(newPassword ? { hint: t('auth.passwordHint', { count: PASSWORD_MIN_LENGTH }) } : {})}
      />
      <Button
        type="submit"
        wide
        isPending={mutation.isPending}
        {...(submitIcon ? { icon: submitIcon } : {})}
      >
        {submitLabel}
      </Button>
    </Form>
  );
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const logIn = useLogIn();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  return (
    <AuthLayout>
      <InstanceChip />
      <div className="auth__intro">
        <h1>{t('auth.welcome')}</h1>
        <p className="muted">{t('auth.welcomeIntro')}</p>
      </div>
      <CredentialsForm
        mutation={logIn}
        newPassword={false}
        submitLabel={t('auth.logIn')}
        onSubmit={(credentials) => {
          logIn.mutate(credentials, {
            onSuccess: () => {
              void navigate(from, { replace: true });
            },
          });
        }}
      />
      <p className="auth__switch">{t('auth.noAccount')}</p>
    </AuthLayout>
  );
}

/** First launch: creates the administrator account while the instance has none. */
export function SetupPage() {
  const { t } = useTranslation();
  const setUp = useSetUp();
  return (
    <AuthLayout>
      <span className="auth__chip">
        <Sparkles aria-hidden size={14} />
        {t('setup.chip')}
      </span>
      <div className="auth__intro">
        <h1>{t('setup.title')}</h1>
        <p className="muted">{t('setup.intro', { host: window.location.host })}</p>
      </div>
      <CredentialsForm
        mutation={setUp}
        newPassword
        submitLabel={t('setup.submit')}
        submitIcon={Shield}
        onSubmit={(credentials) => {
          // Once set up, the setup gate (App.tsx) opens the users page.
          setUp.mutate(credentials);
        }}
      />
      <p className="auth__note">
        <Info aria-hidden size={16} />
        {t('setup.warning')}
      </p>
    </AuthLayout>
  );
}

/** Sign-up with the token of an invitation link (`/invite/:token`). */
export function InvitePage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const navigate = useNavigate();
  const { token = '' } = useParams();
  const preview = useInvitationPreview(token);
  const signUp = useSignUp();

  if (preview.isPending) {
    return (
      <AuthLayout>
        <SkeletonRegion className="auth__skeleton">
          <Bone height={64} radius="var(--radius-lg)" />
          <Bone width="70%" height={28} />
          <Bone height={44} radius="var(--radius-md)" />
          <Bone height={44} radius="var(--radius-md)" />
          <Bone height={44} radius="var(--radius-pill)" />
        </SkeletonRegion>
      </AuthLayout>
    );
  }
  if (preview.isError) {
    return (
      <AuthLayout>
        <ErrorState
          error={preview.error}
          onRetry={() => {
            void preview.refetch();
          }}
        />
      </AuthLayout>
    );
  }
  const data = preview.data;
  const linkRefused = signUp.error instanceof ApiError && signUp.error.code === 'invitationInvalid';
  if (data === null || linkRefused) {
    return (
      <AuthLayout>
        <span className="auth__tile auth__tile--danger">
          <Ban aria-hidden size={22} />
        </span>
        <div className="auth__intro">
          <h1>{t('invite.invalidTitle')}</h1>
          <p className="muted">{t('invite.invalidBody')}</p>
        </div>
        <LinkButton to="/login" wide>
          {t('auth.logIn')}
        </LinkButton>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout>
      <div className="auth__invitation">
        <span className="auth__tile">
          <Link2 aria-hidden size={22} />
        </span>
        <span>
          <strong>{t('invite.invited', { host: window.location.host })}</strong>
          <span className="faint">
            {t('invite.validUntil', { date: formatDate(data.expiresAt, language) })}
          </span>
        </span>
      </div>
      <div className="auth__intro">
        <h1>{t('auth.signUpTitle')}</h1>
        <p className="muted">{t('invite.intro')}</p>
      </div>
      <CredentialsForm
        mutation={signUp}
        newPassword
        submitLabel={t('auth.signUp')}
        onSubmit={(credentials) => {
          signUp.mutate(
            { ...credentials, invitation: token },
            {
              onSuccess: () => {
                void navigate('/', { replace: true });
              },
            },
          );
        }}
      />
      <Link to="/login" className="auth__switch">
        {t('auth.toLogIn')}
      </Link>
    </AuthLayout>
  );
}
