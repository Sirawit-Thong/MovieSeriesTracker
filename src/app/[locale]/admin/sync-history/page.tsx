'use client';

import { useEffect, useState, useCallback, Fragment } from 'react';
import { Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';

type SyncLog = {
  id: number;
  entity: string;
  status: string;
  processed: number;
  errors: number;
  duration: number | null;
  details: string | null;
  startedAt: string;
  endedAt: string | null;
};

type RerunState = {
  kind: 'busy' | 'success' | 'error';
  message: string;
};

type SyncLogsResponse = {
  logs: SyncLog[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

function StatusBadge({ status, t }: { status: string; t: (key: string) => string }) {
  const styles: Record<string, string> = {
    running: 'bg-yellow-500/15 text-yellow-400',
    completed: 'bg-green-500/15 text-green-400',
    failed: 'bg-red-500/15 text-red-400',
    cancelled: 'bg-orange-500/15 text-orange-400',
  };

  const labelKey = `syncHistoryPage.${status}` as const;

  return (
    <span
      className={`inline-block px-2.5 py-0.5 text-xs font-medium rounded-full ${styles[status] ?? 'bg-foreground/10 text-foreground/60'}`}
    >
      {t(labelKey)}
    </span>
  );
}

function formatDuration(ms: number | null): string {
  if (ms == null) return '\u2014';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatDetails(details: string | null): string {
  if (!details) return '\u2014';
  let text = details;
  try {
    text = JSON.stringify(JSON.parse(details), null, 2);
  } catch {
    // Stored details are own-DB JSON strings; non-JSON falls back to raw text.
  }
  return text.length > 4000 ? `${text.slice(0, 4000)}\n\u2026` : text;
}

// SyncLog.entity is stored normalized (movie/tv/person) by acquireSyncLock,
// while POST /api/admin/sync expects movies/tv/persons.
function adminEntityFor(storedEntity: string): string {
  if (storedEntity === 'movie') return 'movies';
  if (storedEntity === 'person') return 'persons';
  return storedEntity;
}

const STATUS_OPTIONS = [
  { value: '', labelKey: 'syncHistoryPage.allStatuses' },
  { value: 'running', labelKey: 'syncHistoryPage.running' },
  { value: 'completed', labelKey: 'syncHistoryPage.completed' },
  { value: 'failed', labelKey: 'syncHistoryPage.failed' },
  { value: 'cancelled', labelKey: 'syncHistoryPage.cancelled' },
] as const;

const ENTITY_OPTIONS = [
  { value: '', labelKey: 'syncHistoryPage.allEntities' },
  { value: 'movie', labelKey: 'stats.movies' },
  { value: 'tv', labelKey: 'stats.tvSeries' },
  { value: 'person', labelKey: 'stats.persons' },
  { value: 'all', labelKey: 'syncPanel.all' },
] as const;

export default function AdminSyncHistoryPage() {
  const t = useTranslations('Admin');
  const [data, setData] = useState<SyncLogsResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [rerunState, setRerunState] = useState<Record<number, RerunState>>({});

  const fetchLogs = useCallback(
    async (p: number, status: string, entity: string, from: string, to: string) => {
      try {
        const params = new URLSearchParams({ page: String(p) });
        if (status) params.set('status', status);
        if (entity) params.set('entity', entity);
        if (from) params.set('dateFrom', from);
        if (to) params.set('dateTo', to);
        const res = await fetch(`/api/admin/sync-logs?${params.toString()}`);
        if (res.ok) {
          const nextData: SyncLogsResponse = await res.json();
          return nextData;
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
    fetchLogs(page, statusFilter, entityFilter, dateFrom, dateTo)
      .then((nextData) => {
        if (!cancelled && nextData) setData(nextData);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, fetchLogs, statusFilter, entityFilter, dateFrom, dateTo]);

  function handleStatusFilter(e: React.ChangeEvent<HTMLSelectElement>) {
    setStatusFilter(e.target.value);
    setPage(1);
  }

  function handleEntityFilter(e: React.ChangeEvent<HTMLSelectElement>) {
    setEntityFilter(e.target.value);
    setPage(1);
  }

  function handleDateFrom(e: React.ChangeEvent<HTMLInputElement>) {
    setDateFrom(e.target.value);
    setPage(1);
  }

  function handleDateTo(e: React.ChangeEvent<HTMLInputElement>) {
    setDateTo(e.target.value);
    setPage(1);
  }

  async function handleRerun(log: SyncLog) {
    setRerunState((prev) => ({
      ...prev,
      [log.id]: { kind: 'busy', message: t('syncHistoryPage.rerunning') },
    }));
    try {
      const res = await fetch('/api/admin/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: adminEntityFor(log.entity) }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setRerunState((prev) => ({
          ...prev,
          [log.id]: { kind: 'success', message: t('syncHistoryPage.rerunSuccess') },
        }));
        const nextData = await fetchLogs(page, statusFilter, entityFilter, dateFrom, dateTo);
        if (nextData) setData(nextData);
      } else {
        setRerunState((prev) => ({
          ...prev,
          [log.id]: {
            kind: 'error',
            message: body.message ?? body.error ?? t('syncHistoryPage.rerunFailed'),
          },
        }));
      }
    } catch {
      setRerunState((prev) => ({
        ...prev,
        [log.id]: { kind: 'error', message: t('syncHistoryPage.rerunFailed') },
      }));
    }
  }

  const csvParams = new URLSearchParams({ format: 'csv' });
  if (statusFilter) csvParams.set('status', statusFilter);
  if (entityFilter) csvParams.set('entity', entityFilter);
  if (dateFrom) csvParams.set('dateFrom', dateFrom);
  if (dateTo) csvParams.set('dateTo', dateTo);
  const csvHref = `/api/admin/sync-logs?${csvParams.toString()}`;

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
          <h1 className="text-3xl font-bold text-white">{t('syncHistoryPage.title')}</h1>
        </div>
        <p className="mt-1 text-foreground/60">{t('syncHistoryPage.subtitle')}</p>
      </div>

      <div className="flex flex-wrap items-end gap-3 mb-6">
        <select
          value={statusFilter}
          onChange={handleStatusFilter}
          aria-label={t('syncHistoryPage.status')}
          className="px-3 py-2 text-sm rounded-lg bg-background border border-border text-foreground focus:outline-none focus:border-primary/50 transition-colors"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {t(opt.labelKey)}
            </option>
          ))}
        </select>
        <select
          value={entityFilter}
          onChange={handleEntityFilter}
          aria-label={t('syncHistoryPage.entity')}
          className="px-3 py-2 text-sm rounded-lg bg-background border border-border text-foreground focus:outline-none focus:border-primary/50 transition-colors"
        >
          {ENTITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {t(opt.labelKey)}
            </option>
          ))}
        </select>
        <label className="block">
          <span className="block text-xs font-medium text-foreground/50 mb-1">
            {t('syncHistoryPage.dateFrom')}
          </span>
          <input
            type="date"
            value={dateFrom}
            onChange={handleDateFrom}
            className="px-3 py-2 text-sm rounded-lg bg-background border border-border text-foreground focus:outline-none focus:border-primary/50 transition-colors"
          />
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-foreground/50 mb-1">
            {t('syncHistoryPage.dateTo')}
          </span>
          <input
            type="date"
            value={dateTo}
            onChange={handleDateTo}
            className="px-3 py-2 text-sm rounded-lg bg-background border border-border text-foreground focus:outline-none focus:border-primary/50 transition-colors"
          />
        </label>
        <a
          href={csvHref}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-surface border border-border text-foreground/80 hover:text-white transition-colors"
        >
          {t('exportCsv')}
        </a>
      </div>

      <div className="bg-surface border border-border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('syncHistoryPage.entity')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('syncHistoryPage.status')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('syncHistoryPage.processed')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('syncHistoryPage.errors')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('syncHistoryPage.duration')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('syncHistoryPage.started')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('syncHistoryPage.ended')}
                </th>
                <th className="text-left px-6 py-3 text-foreground/50 font-medium">
                  {t('actions')}
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && !data && (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-foreground/40">
                    <div className="flex items-center justify-center gap-2">
                      <svg
                        className="animate-spin h-5 w-5 text-primary"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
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
                      {t('loadingSyncLogs')}
                    </div>
                  </td>
                </tr>
              )}
              {data?.logs.map((log) => (
                <Fragment key={log.id}>
                  <tr className="border-b border-border last:border-0">
                    <td className="px-6 py-3">
                      <span className="inline-block px-2.5 py-0.5 text-xs font-medium rounded-full bg-foreground/10 text-foreground/60">
                        {log.entity}
                      </span>
                    </td>
                    <td className="px-6 py-3">
                      <StatusBadge status={log.status} t={t} />
                    </td>
                    <td className="px-6 py-3 text-foreground/70">
                      {(log.processed ?? 0).toLocaleString()}
                    </td>
                    <td className="px-6 py-3">
                      {(log.errors ?? 0) > 0 ? (
                        <span className="text-red-400 font-medium">
                          {(log.errors ?? 0).toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-foreground/40">0</span>
                      )}
                    </td>
                    <td className="px-6 py-3 text-foreground/60">
                      {formatDuration(log.duration ?? null)}
                    </td>
                    <td className="px-6 py-3 text-foreground/60">
                      {new Date(log.startedAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-6 py-3 text-foreground/60">
                      {log.endedAt
                        ? new Date(log.endedAt).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '\u2014'}
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex flex-col items-start gap-1.5">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId((current) => (current === log.id ? null : log.id))
                            }
                            className="px-2.5 py-1 text-xs font-medium rounded-lg bg-background border border-border text-foreground/70 hover:text-white transition-colors"
                          >
                            {expandedId === log.id
                              ? t('syncHistoryPage.hideDetails')
                              : t('syncHistoryPage.details')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRerun(log)}
                            disabled={rerunState[log.id]?.kind === 'busy'}
                            title={t('syncHistoryPage.rerunTitle')}
                            className="px-2.5 py-1 text-xs font-medium rounded-lg bg-primary/15 text-primary border border-primary/30 hover:bg-primary/25 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {rerunState[log.id]?.kind === 'busy'
                              ? t('syncHistoryPage.rerunning')
                              : t('syncHistoryPage.rerun')}
                          </button>
                        </div>
                        {rerunState[log.id] && (
                          <p
                            className={`text-xs ${
                              rerunState[log.id].kind === 'error'
                                ? 'text-red-400'
                                : rerunState[log.id].kind === 'success'
                                  ? 'text-green-400'
                                  : 'text-foreground/50'
                            }`}
                          >
                            {rerunState[log.id].message}
                          </p>
                        )}
                      </div>
                    </td>
                  </tr>
                  {expandedId === log.id && (
                    <tr className="border-b border-border last:border-0">
                      <td colSpan={8} className="px-6 py-3 bg-background/50">
                        <pre className="text-xs text-foreground/70 overflow-x-auto whitespace-pre-wrap break-words">
                          {formatDetails(log.details)}
                        </pre>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {data && data.logs.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-foreground/40">
                    {t('syncHistoryPage.noLogs')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-border">
            <p className="text-sm text-foreground/50">
              {t('pagination', { page: data.page, totalPages: data.totalPages, count: data.total })}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1.5 text-sm rounded-lg bg-background border border-border text-foreground/70 hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                {t('previous')}
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                disabled={page >= data.totalPages}
                className="px-3 py-1.5 text-sm rounded-lg bg-background border border-border text-foreground/70 hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                {t('next')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
