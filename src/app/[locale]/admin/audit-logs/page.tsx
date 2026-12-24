'use client';

import { Fragment, useEffect, useState, useCallback } from 'react';
import { Link } from '@/i18n/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { formatDateTime } from '@/lib/format-date';
import AdminPagination from '@/components/admin/AdminPagination';
import AdminSpinner from '@/components/admin/AdminSpinner';
import AdminEmptyState from '@/components/admin/AdminEmptyState';

type AuditLog = {
  id: number;
  actorId: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: unknown;
  createdAt: string;
  actor: { id: string; name: string | null; email: string } | null;
};

type AuditLogsResponse = {
  logs: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

const ACTION_OPTIONS = [
  '',
  'user.role_update',
  'user.ban',
  'user.unban',
  'user.delete',
  'media.delete',
  'watchlist.delete',
  'annotation.delete',
  'sync.start',
  'sync.stop',
  'sync.item',
];

export default function AdminAuditLogsPage() {
  const t = useTranslations('Admin');
  const locale = useLocale();
  const [data, setData] = useState<AuditLogsResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [actorInput, setActorInput] = useState('');
  const [debouncedActorId, setDebouncedActorId] = useState('');
  const [action, setAction] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<number>>(new Set());

  const fetchLogs = useCallback(
    async (p: number, actorId: string, a: string, from: string, to: string) => {
      try {
        const params = new URLSearchParams({ page: String(p) });
        if (actorId) params.set('actorId', actorId);
        if (a) params.set('action', a);
        if (from) params.set('dateFrom', from);
        if (to) params.set('dateTo', to);
        const res = await fetch(`/api/admin/audit-logs?${params.toString()}`);
        if (res.ok) {
          return (await res.json()) as AuditLogsResponse;
        }
        return null;
      } catch {
        return null;
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    fetchLogs(page, debouncedActorId, action, dateFrom, dateTo)
      .then((nextData) => {
        if (!cancelled) {
          if (nextData) {
            setData(nextData);
            setError(null);
          } else {
            setError(t('loadError'));
          }
        }
      })
      .catch(() => {
        if (!cancelled) setError(t('loadError'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, fetchLogs, debouncedActorId, action, dateFrom, dateTo, t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedActorId(actorInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [actorInput]);

  function toggleExpanded(id: number) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const selectClassName =
    'px-3 py-2 text-sm rounded-lg bg-background border border-border text-foreground focus:outline-none focus:border-primary/50 transition-colors';

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <Link href="/admin" className="text-foreground/60 hover:text-white transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </Link>
          <h1 className="text-3xl font-bold text-white">{t('auditPage.title')}</h1>
        </div>
        <p className="mt-1 text-foreground/60">{t('auditPage.subtitle')}</p>
      </div>

      <div className="flex flex-col sm:flex-row flex-wrap gap-3 mb-6">
        <input
          type="text"
          value={actorInput}
          onChange={(e) => setActorInput(e.target.value)}
          placeholder={t('auditPage.actorId')}
          aria-label={t('auditPage.actorId')}
          className="flex-1 min-w-[180px] px-4 py-2 text-sm rounded-lg bg-background border border-border text-foreground placeholder:text-foreground/40 focus:outline-none focus:border-primary/50 transition-colors"
        />
        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          aria-label={t('auditPage.action')}
          className={selectClassName}
        >
          <option value="">{t('auditPage.allActions')}</option>
          {ACTION_OPTIONS.filter(Boolean).map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-foreground/60">
          {t('auditPage.dateFrom')}
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className={selectClassName}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-foreground/60">
          {t('auditPage.dateTo')}
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className={selectClassName}
          />
        </label>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg">
          {error}
        </div>
      )}

      <div className="bg-surface border border-border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('auditPage.time')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('auditPage.actor')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('auditPage.action')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('auditPage.target')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('auditPage.details')}
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && !data && (
                <tr>
                  <td colSpan={5}>
                    <AdminSpinner label={t('auditPage.loadingLogs')} />
                  </td>
                </tr>
              )}
              {data?.logs.map((log) => {
                const expanded = expandedIds.has(log.id);
                const metadataText =
                  log.metadata == null ? '' : JSON.stringify(log.metadata, null, 2).slice(0, 2000);
                return (
                  <Fragment key={log.id}>
                    <tr className="border-b border-border last:border-0">
                      <td className="px-6 py-3 text-foreground/60 whitespace-nowrap">
                        {formatDateTime(log.createdAt, locale)}
                      </td>
                      <td className="px-6 py-3">
                        <div>
                          <div className="text-foreground">{log.actor?.name ?? '\u2014'}</div>
                          <div className="text-xs text-foreground/50">
                            {log.actor?.email ?? log.actorId ?? ''}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-3">
                        <span className="inline-block px-2.5 py-0.5 text-xs font-medium rounded-full bg-foreground/10 text-foreground/60 font-mono">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-foreground/60 font-mono text-xs">
                        {log.targetType || log.targetId
                          ? `${log.targetType ?? ''}${log.targetType && log.targetId ? ':' : ''}${log.targetId ?? ''}`
                          : '\u2014'}
                      </td>
                      <td className="px-6 py-3">
                        {metadataText ? (
                          <button
                            type="button"
                            onClick={() => toggleExpanded(log.id)}
                            className="text-primary hover:text-primary-hover transition-colors"
                          >
                            {expanded ? t('auditPage.hideDetails') : t('auditPage.details')}
                          </button>
                        ) : (
                          <span className="text-foreground/40">—</span>
                        )}
                      </td>
                    </tr>
                    {expanded && metadataText && (
                      <tr
                        key={`${log.id}-details`}
                        className="border-b border-border last:border-0"
                      >
                        <td colSpan={5} className="px-6 py-3">
                          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-background border border-border p-3 text-xs text-foreground/70">
                            {metadataText}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {data && data.logs.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <AdminEmptyState message={t('auditPage.noLogs')} />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {data && (
          <AdminPagination
            page={data.page}
            totalPages={data.totalPages}
            onPageChange={setPage}
            total={data.total}
          />
        )}
      </div>
    </div>
  );
}
