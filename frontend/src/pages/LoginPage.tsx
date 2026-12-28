import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { Button, ErrorNotice, Field, Input } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { env } from '@/lib/env';
import { fieldError } from '@/lib/errors';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { loginSchema } from '@/features/auth/schemas';
import type { LoginValues } from '@/features/auth/schemas';

export function LoginPage() {
  const { login, busy, error, clearError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [resetNote, setResetNote] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    clearError();
    try {
      await login(values.email, values.password, rememberMe);
      navigate(from, { replace: true });
    } catch {
      // The provider exposes the normalized error below the form.
    }
  });

  return (
    <AuthLayout
      title="Welcome back."
      subtitle="Sign in to continue exploring your codebase."
      footer={
        <p>
          New to RepoVerse? <Link to="/register">Create an account.</Link>
        </p>
      }
    >
      <form className="rv-auth-form" onSubmit={onSubmit} noValidate>
        <AnimatePresence>
          {error ? (
            <motion.div
              key="auth-error"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              <ErrorNotice error={error} compact />
            </motion.div>
          ) : null}
        </AnimatePresence>

        <Field
          label="Email"
          htmlFor="email"
          error={errors.email?.message ?? fieldError(error, 'email')}
        >
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            autoFocus
            {...register('email')}
          />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message ?? fieldError(error, 'password')}
        >
          <div className="rv-pw-wrap">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              {...register('password')}
            />
            <button
              type="button"
              className="rv-pw-toggle"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </Field>

        <div className="rv-auth-options">
          <label className="rv-check" htmlFor="remember-me">
            <input
              id="remember-me"
              type="checkbox"
              className="rv-check__input"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <span className={`rv-check__box ${rememberMe ? 'rv-check__box--checked' : ''}`} aria-hidden="true">
              <AnimatePresence initial={false}>
                {rememberMe ? (
                  <motion.span
                    key="check"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    style={{ display: 'grid', placeItems: 'center' }}
                  >
                    <Check size={11} strokeWidth={3} />
                  </motion.span>
                ) : null}
              </AnimatePresence>
            </span>
            <span className="rv-check__label">Remember me</span>
          </label>

          <button
            type="button"
            className="rv-forgot-link"
            onClick={() => setResetNote((v) => !v)}
          >
            Forgot password?
          </button>
        </div>

        <AnimatePresence>
          {resetNote ? (
            <motion.p
              key="reset-note"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="rv-auth-hint"
            >
              Self-service password recovery is not configured on this server yet. Contact your
              workspace administrator to reset credentials.
            </motion.p>
          ) : null}
        </AnimatePresence>

        <Button type="submit" variant="primary" size="lg" loading={busy} className="auth-form__submit">
          Sign in
        </Button>

        <div className="rv-auth-divider">
          <span>or</span>
        </div>

        <a className="btn btn--secondary btn--lg auth-oauth" href={`${env.apiBaseUrl}/api/v1/auth/google`}>
          <Icon name="google" size={17} />
          Continue with Google
        </a>
        <p className="auth-hint" style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
          Google sign-in is available when the server has OAuth credentials configured.
        </p>
      </form>
    </AuthLayout>
  );
}
