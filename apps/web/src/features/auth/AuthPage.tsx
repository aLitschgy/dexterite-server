// SPDX-License-Identifier: AGPL-3.0-only
import { PASSWORD_MIN_LENGTH, passwordIssues } from '@dexterite/domain';
import { type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Form } from 'react-aria-components';
import { Link, useLocation, useNavigate } from 'react-router';
import { ApiError } from '../../api/client.ts';
import { useInstance, useLogIn, useSignUp } from '../../api/hooks.ts';
import { Logo } from '../../app/Logo.tsx';
import { errorMessage } from '../../lib/errors.ts';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/Field.tsx';
import { ServerChip } from './ServerChip.tsx';

type Mode = 'login' | 'signup';

export function AuthPage({ mode }: { mode: Mode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const instance = useInstance();
  const logIn = useLogIn();
  const signUp = useSignUp();
  const mutation = mode === 'login' ? logIn : signUp;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localIssue, setLocalIssue] = useState<string | null>(null);

  const signupClosed = instance.data?.signup === 'closed';
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    setLocalIssue(null);
    if (mode === 'signup') {
      const issue = passwordIssues(password, email)[0];
      if (issue) {
        setLocalIssue(issue.code);
        return;
      }
    }
    mutation.mutate(
      { email, password },
      {
        onSuccess: () => {
          void navigate(from, { replace: true });
        },
      },
    );
  };

  const error = mutation.error;
  const emailErrors =
    error instanceof ApiError && error.issueCodes('/email').length > 0
      ? [t('auth.errors.email')]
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
    <div className="auth">
      <div className="auth__aside" aria-hidden>
        <div className="auth__aside-inner">
          <Logo size={56} />
          <p className="auth__tagline">{t('app.tagline')}</p>
        </div>
      </div>
      <div className="auth__main">
        <div className="auth__card">
          <div className="auth__brand">
            <Logo size={40} />
            <span>{t('app.name')}</span>
          </div>
          <h1>{mode === 'login' ? t('auth.logInTitle') : t('auth.signUpTitle')}</h1>
          <ServerChip />
          {mode === 'signup' && signupClosed ? (
            <p className="form-error" role="alert">
              {t('auth.signupClosed')}
            </p>
          ) : (
            <Form className="form" onSubmit={onSubmit} validationBehavior="aria">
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
              />
              <TextField
                label={t('auth.password')}
                type="password"
                name="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                isRequired
                value={password}
                onChange={setPassword}
                errors={passwordErrors}
                {...(mode === 'signup'
                  ? { hint: t('auth.passwordHint', { count: PASSWORD_MIN_LENGTH }) }
                  : {})}
              />
              <Button type="submit" wide isPending={mutation.isPending}>
                {mode === 'login' ? t('auth.logIn') : t('auth.signUp')}
              </Button>
            </Form>
          )}
          {mode === 'login' ? (
            !signupClosed && (
              <Link to="/signup" className="auth__switch">
                {t('auth.toSignUp')}
              </Link>
            )
          ) : (
            <Link to="/login" className="auth__switch">
              {t('auth.toLogIn')}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
