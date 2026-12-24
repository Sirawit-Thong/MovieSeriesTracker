'use client';

import { useState, useEffect, type FormEvent } from 'react';
import { useSession, signOut } from 'next-auth/react';
import Image from 'next/image';
import { useRouter } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

type UserProfile = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: string;
  createdAt: string;
};

export default function ProfilePage() {
  const t = useTranslations('Profile');
  const { status } = useSession();
  const router = useRouter();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);

  const [editName, setEditName] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameMessage, setNameMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  useEffect(() => {
    if (status !== 'authenticated') return;

    async function fetchProfile() {
      setIsLoadingProfile(true);
      try {
        const res = await fetch('/api/auth/profile');
        if (res.ok) {
          const data: UserProfile = await res.json();
          setProfile(data);
          setEditName(data.name ?? '');
        }
      } catch {
      } finally {
        setIsLoadingProfile(false);
      }
    }

    fetchProfile();
  }, [status]);

  async function handleUpdateName(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNameMessage(null);

    if (!editName.trim() || editName.trim().length < 2) {
      setNameMessage({ type: 'error', text: t('nameTooShort') });
      return;
    }

    setIsSavingName(true);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim() }),
      });

      if (!res.ok) {
        const data = await res.json();
        setNameMessage({ type: 'error', text: data.error || t('updateNameFailed') });
        return;
      }

      const updated = await res.json();
      setProfile((prev) => (prev ? { ...prev, name: updated.name } : prev));
      setNameMessage({ type: 'success', text: t('nameUpdated') });
    } catch {
      setNameMessage({ type: 'error', text: t('somethingWrong') });
    } finally {
      setIsSavingName(false);
    }
  }

  async function handleChangePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPasswordMessage(null);

    if (!currentPassword) {
      setPasswordMessage({ type: 'error', text: t('currentPasswordRequired') });
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      setPasswordMessage({ type: 'error', text: t('newPasswordTooShort') });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: t('passwordsDoNotMatch') });
      return;
    }

    setIsSavingPassword(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      if (!res.ok) {
        const data = await res.json();
        setPasswordMessage({ type: 'error', text: data.error || t('changePasswordFailed') });
        return;
      }

      setPasswordMessage({ type: 'success', text: t('passwordChanged') });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      setPasswordMessage({ type: 'error', text: t('somethingWrong') });
    } finally {
      setIsSavingPassword(false);
    }
  }

  if (status === 'loading' || isLoadingProfile) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4">
        <div className="w-full max-w-2xl space-y-6">
          <div className="h-8 w-48 bg-surface rounded animate-pulse" />
          <div className="bg-surface border border-border rounded-xl p-8 space-y-4">
            <div className="h-4 w-32 bg-background rounded animate-pulse" />
            <div className="h-10 w-full bg-background rounded animate-pulse" />
            <div className="h-4 w-32 bg-background rounded animate-pulse" />
            <div className="h-10 w-full bg-background rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-foreground/60 mb-4">{t('loadFailed')}</p>
          <Link
            href="/"
            className="text-primary hover:text-primary-hover font-medium transition-colors"
          >
            {t('goHome')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] px-4 py-8 md:min-h-[calc(100vh-4rem)] md:px-6 md:py-12 lg:px-8">
      <div className="mx-auto max-w-2xl space-y-8 lg:grid lg:max-w-5xl lg:grid-cols-2 lg:gap-8 lg:space-y-0">
        <div className="lg:col-span-2">
          <h1 className="text-3xl font-bold text-white">{t('title')}</h1>
          <p className="mt-1 text-foreground/60">{t('subtitle')}</p>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6 lg:col-span-2">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            {profile.image ? (
              <Image
                src={profile.image}
                alt={profile.name ?? t('user')}
                width={64}
                height={64}
                loading="eager"
                className="w-16 h-16 rounded-full border-2 border-border"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-primary/20 border-2 border-primary/30 flex items-center justify-center">
                <span className="text-2xl font-bold text-primary">
                  {(profile.name ?? profile.email ?? '?')[0].toUpperCase()}
                </span>
              </div>
            )}
            <div>
              <h2 className="text-lg font-semibold text-white">{profile.name ?? t('unnamed')}</h2>
              <p className="text-sm text-foreground/60">{profile.email}</p>
              <p className="text-xs text-foreground/40 mt-0.5">
                {t('memberSince', { date: new Date(profile.createdAt).toLocaleDateString() })}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6">
          <h3 className="text-lg font-semibold text-white mb-4">{t('editName')}</h3>
          <form onSubmit={handleUpdateName} className="space-y-4">
            {nameMessage && (
              <div
                className={`px-4 py-3 rounded-lg text-sm ${
                  nameMessage.type === 'success'
                    ? 'bg-green-500/10 border border-green-500/20 text-green-400'
                    : 'bg-red-500/10 border border-red-500/20 text-red-400'
                }`}
              >
                {nameMessage.text}
              </div>
            )}

            <div>
              <label
                htmlFor="profile-name"
                className="block text-sm font-medium text-foreground/70 mb-1.5"
              >
                {t('displayName')}
              </label>
              <input
                id="profile-name"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder={t('namePlaceholder')}
                className="w-full px-4 py-2.5 bg-background border border-border rounded-lg
                  text-foreground placeholder:text-foreground/30
                  focus:outline-none focus:border-primary/50 transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={isSavingName}
              className="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white
                font-medium rounded-lg transition-colors disabled:opacity-50
                disabled:cursor-wait flex items-center gap-2"
            >
              {isSavingName && (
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
              {isSavingName ? t('saving') : t('saveName')}
            </button>
          </form>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">{t('changePassword')}</h3>
            <button
              type="button"
              onClick={() => setShowPasswordForm((v) => !v)}
              aria-expanded={showPasswordForm}
              aria-label={t('changePassword')}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-foreground/60 transition-colors hover:text-white lg:hidden"
            >
              <svg
                className={`h-5 w-5 transition-transform ${showPasswordForm ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
              </svg>
            </button>
          </div>
          <div className={showPasswordForm ? 'block' : 'hidden lg:block'}>
            <form onSubmit={handleChangePassword} className="space-y-4">
              {passwordMessage && (
                <div
                  className={`px-4 py-3 rounded-lg text-sm ${
                    passwordMessage.type === 'success'
                      ? 'bg-green-500/10 border border-green-500/20 text-green-400'
                      : 'bg-red-500/10 border border-red-500/20 text-red-400'
                  }`}
                >
                  {passwordMessage.text}
                </div>
              )}

              <div>
                <label
                  htmlFor="current-password"
                  className="block text-sm font-medium text-foreground/70 mb-1.5"
                >
                  {t('currentPassword')}
                </label>
                <input
                  id="current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={t('currentPasswordPlaceholder')}
                  autoComplete="current-password"
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-lg
                  text-foreground placeholder:text-foreground/30
                  focus:outline-none focus:border-primary/50 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="new-password"
                  className="block text-sm font-medium text-foreground/70 mb-1.5"
                >
                  {t('newPassword')}
                </label>
                <input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t('newPasswordPlaceholder')}
                  autoComplete="new-password"
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-lg
                  text-foreground placeholder:text-foreground/30
                  focus:outline-none focus:border-primary/50 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-sm font-medium text-foreground/70 mb-1.5"
                >
                  {t('confirmPassword')}
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t('confirmPasswordPlaceholder')}
                  autoComplete="new-password"
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-lg
                  text-foreground placeholder:text-foreground/30
                  focus:outline-none focus:border-primary/50 transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={isSavingPassword}
                className="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white
                font-medium rounded-lg transition-colors disabled:opacity-50
                disabled:cursor-wait flex items-center gap-2"
              >
                {isSavingPassword && (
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
                {isSavingPassword ? t('changing') : t('changePasswordSubmit')}
              </button>
            </form>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6">
          <Link
            href="/watchlists"
            className="flex items-center justify-between text-foreground/80 hover:text-white transition-colors group"
          >
            <span className="flex items-center gap-2 font-medium">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"
                />
              </svg>
              {t('watchlists')}
            </span>
            <svg
              className="w-4 h-4 text-foreground/40 group-hover:text-white transition-colors"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6">
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: '/' })}
            className="px-5 py-2.5 border border-red-500/30 text-red-400
              hover:bg-red-500/10 font-medium rounded-lg transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
            {t('signOut')}
          </button>
        </div>
      </div>
    </div>
  );
}
