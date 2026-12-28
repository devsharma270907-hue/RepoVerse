import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { Button, ErrorNotice, Field, Input } from '@/components/ui';
import { fieldError } from '@/lib/errors';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { registerSchema } from '@/features/auth/schemas';
import type { RegisterValues } from '@/features/auth/schemas';

export function RegisterPage() {
  const { register: registerUser, busy, error, clearError } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    clearError();
    try {
      await registerUser(values.name, values.email, values.password);
      navigate('/', { replace: true });
    } catch {
      // Provider error is rendered below.
    }
  });

  return (
    <AuthLayout
      title="Create your account."
      subtitle="Analyze repositories, map dependencies and explore with grounded AI."
      footer={
        <p>
          Already have an account? <Link to="/login">Sign in.</Link>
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

        <Field label="Name" htmlFor="name" error={errors.name?.message ?? fieldError(error, 'name')}>
          <Input
            id="name"
            type="text"
            autoComplete="name"
            placeholder="Ada Lovelace"
            autoFocus
            {...register('name')}
          />
        </Field>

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
            {...register('email')}
          />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          hint="At least 8 characters."
          error={errors.password?.message ?? fieldError(error, 'password')}
        >
          <div className="rv-pw-wrap">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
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

        <Field
          label="Confirm password"
          htmlFor="confirmPassword"
          error={errors.confirmPassword?.message}
        >
          <Input
            id="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="••••••••"
            {...register('confirmPassword')}
          />
        </Field>

        <Button type="submit" variant="primary" size="lg" loading={busy} className="auth-form__submit">
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
