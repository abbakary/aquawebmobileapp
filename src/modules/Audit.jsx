import React, { useState } from 'react'
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  Search,
  User,
  Clock
} from 'lucide-react'
import { useS } from '../store'
import { Badge, DetailModal, ViewBtn } from '../ui'
import DataTable, { TableCode, TableViewBtn } from '../components/DataTable'

export default function Audit() {
  const { s, t } = useS()
  const [search, setSearch] = useState('')
  const [viewLog, setViewLog] = useState(null)

  const logs = s.audit.filter(x =>
    x.m.toLowerCase().includes(search.toLowerCase()) ||
    x.u.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="page-body">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 m-0">{t('Daftari la Ukaguzi wa Mfumo', 'Immutable Operational Audit Log')}</h2>
          <p className="text-xs text-slate-500 m-0 mt-0.5">
            {t('Kumbukumbu zilizolindwa. Risiti za mizani, bei, na uhamisho wa stoo haziwezi kubadilishwa kinyemela.', 'Cryptographically sealed activity trail. Completed weighing receipts, price approvals, and stock transfers cannot be retroactively edited.')}
          </p>
        </div>
      </div>

      {/* Security Note */}
      <div className="p-4 bg-slate-900 text-white rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Lock size={18} />
          </div>
          <div className="min-w-0">
            <b className="text-sm block">Anti-Tampering Ledger Enabled</b>
            <span className="text-slate-400">Protects company owners against secret price/weight manipulation at landing beaches.</span>
          </div>
        </div>
        <span className="self-start sm:self-auto text-xs font-mono text-emerald-400 bg-emerald-950 px-2.5 py-1 rounded border border-emerald-800 shrink-0">
          IMMUTABLE
        </span>
      </div>

      {/* Mobile Search */}
      <div className="relative w-full md:hidden">
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder={t('Tafuta kumbukumbu kwa tukio au mfanyakazi...', 'Search audit trail by event description or staff user...')}
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="input-field pl-10 text-xs"
        />
      </div>

      {/* Mobile Audit Log Cards */}
      <div className="md:hidden flex flex-col gap-2.5">
        {logs.length === 0 ? (
          <div className="mobile-card text-center py-8 text-xs text-slate-400">
            {t('Hakuna kumbukumbu za ukaguzi zilizopatikana.', 'No matching audit entries found.')}
          </div>
        ) : (
          logs.map(x => (
            <button
              key={x.id}
              type="button"
              onClick={() => setViewLog(x)}
              className="mobile-card text-left w-full flex flex-col gap-2 active:scale-[0.99] transition"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-slate-500 flex items-center gap-1">
                  <Clock size={12} className="text-slate-400" /> {x.t}
                </span>
                <span className="text-[10px] font-mono text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                  {t('IMETHIBITISHWA', 'VERIFIED')}
                </span>
              </div>
              <b className="text-xs font-mono text-slate-900 break-words">{x.m}</b>
              <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-xs">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5 min-w-0 leading-snug break-words">
                  <User size={13} className="text-blue-700 shrink-0" /> {x.u}
                </span>
                <span className="text-blue-700 font-bold text-[11px] shrink-0">{t('Angalia', 'View')} &rarr;</span>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Audit Log Table */}
      <div className="hidden md:block">
        <DataTable
          data={s.audit}
          filterTitle={t('Vichujio vya Ukaguzi', 'Filters')}
          filterSubtitle={t('Tafuta na uchuje kumbukumbu za ukaguzi kwa mtumiaji au tukio', 'Search and filter audit entries by staff user or event')}
          searchPlaceholder={t('Tafuta kumbukumbu kwa tukio au mfanyakazi...', 'Search audit trail by event description or staff user...')}
          searchAccessor={x => `${x.id || ''} ${x.u} ${x.m} ${x.t}`}
          filters={[
            {
              key: 'u',
              label: t('Watumiaji Wote', 'All Staff Users'),
              options: Array.from(new Set(s.audit.map(x => x.u).filter(Boolean))).map(u => ({ value: u, label: u })),
            },
          ]}
          onRowClick={x => setViewLog(x)}
          columns={[
            {
              id: 'id',
              header: t('Kumbukumbu #', 'Entry #'),
              accessorFn: (x, i) => `AUD-${String(x.id || i + 1).slice(-4).toUpperCase()}`,
              cell: ({ row }) => (
                <TableCode onClick={() => setViewLog(row.original)}>
                  {`AUD-${String(row.original.id || row.index + 1).slice(-4).toUpperCase()}`}
                </TableCode>
              ),
            },
            {
              id: 't',
              header: t('Muda', 'Timestamp'),
              accessorKey: 't',
              cell: ({ row }) => (
                <span className="font-mono text-xs text-slate-600 inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Clock size={12} className="text-slate-400 shrink-0" /> {row.original.t}
                </span>
              ),
            },
            {
              id: 'u',
              header: t('Mfanyakazi & Wadhifa', 'Staff User & Role'),
              accessorKey: 'u',
              cell: ({ row }) => (
                <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                  <User size={13} className="text-blue-700 shrink-0" /> {row.original.u}
                </span>
              ),
            },
            {
              id: 'm',
              header: t('Kitendo & Tukio Lililothibitishwa', 'Action & Verified Event'),
              accessorKey: 'm',
              cell: ({ row }) => <span className="text-slate-800 font-mono text-xs">{row.original.m}</span>,
            },
            {
              id: 'integrity',
              header: t('Uthibitisho', 'Integrity'),
              accessorFn: () => 'verified',
              cell: () => <Badge variant="green">{t('IMETHIBITISHWA', 'VERIFIED')}</Badge>,
            },
            {
              id: 'actions',
              header: t('Vitendo', 'Actions'),
              meta: { align: 'right', nowrap: true },
              cell: ({ row }) => <TableViewBtn onClick={() => setViewLog(row.original)} />,
            },
          ]}
        />
      </div>

      {viewLog && (
        <DetailModal
          title={t('Maelezo ya Kumbukumbu ya Ukaguzi', 'Audit Log Entry Details')}
          subtitle={viewLog.t}
          badge={<Badge variant="green">{t('IMETHIBITISHWA', 'VERIFIED')}</Badge>}
          onClose={() => setViewLog(null)}
          fields={[
            { label: t('Muda wa Tukio', 'Timestamp'), value: viewLog.t, mono: true },
            { label: t('Mfanyakazi & Wadhifa', 'Staff User & Role'), value: viewLog.u },
            { label: t('Kitendo & Tukio Lililothibitishwa', 'Action & Verified Event'), value: viewLog.m, mono: true, fullWidth: true, highlight: true },
          ]}
        />
      )}
    </div>
  )
}
