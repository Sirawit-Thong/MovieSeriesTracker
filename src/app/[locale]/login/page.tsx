'use client';

import { Suspense, useState, type FormEvent } from 'react';
import { signIn, signOut, useSession } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import { Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';

function LoginForm() {
  const t = useTranslations('Login');
  const tProfile = useTranslations('Profile');
  const router = useRouter();
  const { status } = useSession();
  const searchParams = useSearchParams();
  const urlError = searchParams.get('error');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // ?error= arrives from the proxy's banned redirect and from OAuth
  // callbacks (AccessDenied, OAuthAccountNotLinked, ...): banned gets its
  // own copy, every other value falls back to the generic auth error.
  const urlErrorMessage =
    urlError === 'banned' ? t('errorBanned') : urlError ? t('errorGeneric') : '';
  const bannerError = error || urlErrorMessage;
  const showSignOut = urlError === 'banned' && status === 'authenticated';

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError(t('emailRequired'));
      return;
    }
    if (!password) {
      setError(t('passwordRequired'));
      return;
    }

    setIsLoading(true);
    try {
      const result = await signIn('credentials', {
        email: email.trim(),
        password,
        redirect: false,
      });

      if (result?.error) {
        setError(t('invalidCredentials'));
      } else {
        router.push('/');
        router.refresh();
      }
    } catch {
      setError(t('somethingWrong'));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center px-4 py-10 md:min-h-[calc(100vh-4rem)]">
      <div className="w-full lg:grid lg:max-w-4xl lg:grid-cols-2 lg:items-center lg:gap-10">
        <div className="hidden flex-col items-center justify-center gap-6 rounded-2xl border border-border bg-surface/50 px-10 py-14 text-center lg:flex">
          <p className="max-w-sm text-2xl font-bold leading-snug text-white">{t('subtitle')}</p>
        </div>
        <div className="mx-auto w-full max-w-md lg:mx-0">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-white">
              {t.rich('title', { app: (chunks) => <span className="text-primary">{chunks}</span> })}
            </h1>
            <p className="mt-2 text-foreground/60">{t('subtitle')}</p>
          </div>

          <div className="bg-surface border border-border rounded-xl p-8">
            <form onSubmit={handleSubmit} className="space-y-5">
              {bannerError && (
                <div className="px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                  {bannerError}
                </div>
              )}

              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-foreground/70 mb-1.5"
                >
                  {t('email')}
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('emailPlaceholder')}
                  autoComplete="email"
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-lg
                  text-foreground placeholder:text-foreground/30
                  focus:outline-none focus:border-primary/50 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-foreground/70 mb-1.5"
                >
                  {t('password')}
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('passwordPlaceholder')}
                  autoComplete="current-password"
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-lg
                  text-foreground placeholder:text-foreground/30
                  focus:outline-none focus:border-primary/50 transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 px-4 bg-primary hover:bg-primary-hover text-white
                font-medium rounded-lg transition-colors disabled:opacity-50
                disabled:cursor-wait flex items-center justify-center gap-2"
              >
                {isLoading && (
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                )}
                {isLoading ? t('signingIn') : t('signIn')}
              </button>
            </form>

            {showSignOut && (
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: '/' })}
                className="mt-4 w-full px-5 py-2.5 border border-red-500/30 text-red-400
                hover:bg-red-500/10 font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 013-3h4a3 3 0 013 3v1"
                  />
                </svg>
                {tProfile('signOut')}
              </button>
            )}
          </div>

          {process.env.NEXT_PUBLIC_ALLOW_REGISTRATION !== 'false' && (
            <p className="mt-6 text-center text-sm text-foreground/60">
              {t('noAccount')}{' '}
              <Link
                href="/register"
                className="text-primary hover:text-primary-hover font-medium transition-colors"
              >
                {t('createOne')}
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// useSearchParams in LoginForm needs a Suspense boundary (same pattern as
// the search page), or the build bails out to client-side rendering.
export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-[calc(100vh-4rem)]" />}>
      <LoginForm />
    </Suspense>
  );
}
