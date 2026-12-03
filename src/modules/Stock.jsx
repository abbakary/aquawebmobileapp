import React, { useState } from 'react'
import {
  Warehouse,
  ArrowRightLeft,
  Trash2,
  QrCode,
  Thermometer,
  ChevronRight,
  Truck,
  Package
} from 'lucide-react'
import { useS, landed, normalizeGrade } from '../store'
import { Modal, Field, Badge, FishPhoto, FISH_PHOTOS, TraceabilityModal, DetailModal, ViewBtn, f, tzs } from '../ui'
import DataTable, { TableCode, TableStack, TableViewBtn } from '../components/DataTable'

export default function Stock({ go }) {
  const { s, a, B, t, spLabel, gradeLabel } = useS()
  const [m, setM] = useState(null)
  const [selectedBatch, setSelectedBatch] = useState(null)
  const [viewStockRow, setViewStockRow] = useState(null)
  const [traceBatch, setTraceBatch] = useState(null)
  const [d, setD] = useState({ b: '', to: '', kg: '', why: '' })
  const [tab, setTab] = useState('live')

  const live = s.batches.filter(b => b.rem > 0 && b.st === 'accepted')
  const W = b => b.wh || s.wh[0]
  const bid = d.b || live[0]?.id
  const bb = s.batches.find(x => x.id === bid)
  const to = d.to && d.to !== W(bb || {}) ? d.to : s.wh.find(w => w !== W(bb || {}))
  const set = k => e => setD({ ...d, [k]: e.target.value })

  const baseSpecs = [
    { sp: 'Nile Perch', grade: 'Large' },
    { sp: 'Nile Perch', grade: 'Medium' },
    { sp: 'Tilapia', grade: 'Large' },
    { sp: 'Dagaa (Sardines)', grade: 'Medium' },
    { sp: 'Catfish', grade: 'Large' }
  ]
  const seenSpecs = new Set(baseSpecs.map(x => `${x.sp}|${x.grade}`))
  ;(s.batches || []).forEach(b => {
    const g = normalizeGrade(b.grade || 'Large')
    const k = `${b.sp}|${g}`
    if (!seenSpecs.has(k)) {
      seenSpecs.add(k)
      baseSpecs.push({ sp: b.sp, grade: g })
    }
  })

  const speciesRows = baseSpecs.map(spec => {
    const batches = s.batches.filter(b => b.sp === spec.sp && normalizeGrade(b.grade || 'Large') === spec.grade)
    const received = batches.reduce((acc, b) => acc + b.kg, 0)
    const available = batches.filter(b => b.st === 'accepted').reduce((acc, b) => acc + b.rem, 0)
    const sold = s.sales
      .filter(x => x.sp === spec.sp && normalizeGrade(x.grade || 'Large') === spec.grade)
      .reduce((acc, x) => acc + x.kg, 0)
    const avgPrice = batches.length ? Math.round(batches.reduce((acc, b) => acc + b.price, 0) / batches.length) : 7000
    const valuation = available * avgPrice
    return { ...spec, received, sold, available, valuation, avgPrice }
  }).filter(r => r.received > 0 || r.available > 0)

  const totalAvailable = speciesRows.reduce((acc, r) => acc + r.available, 0)
  const totalValuation = speciesRows.reduce((acc, r) => acc + r.valuation, 0)

  const openTransferForBatch = batch => {
    setSelectedBatch(null)
    setD({ b: batch.id, to: s.wh.find(w => w !== W(batch)) || '', kg: '', why: '' })
    setM('tr')
  }

  return (
    <div className="page-body">
      {/* Desktop Top Header & Actions */}
      <div className="hidden md:flex md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 m-0">{t('Stoo ya Samaki na Vyumba Baridi', 'Fish Stock & Cold Storage Inventory')}</h2>
          <p className="text-xs text-slate-500 m-0 mt-0.5">
            {t('Ufuatiliaji wa mizigo ya GS1/FiRCIS, kumbukumbu za joto, na thamani ya stoo baridi.', 'GS1/FiRCIS batch lot tracking, temperature logs, and cold room storage valuation.')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setM('tr')} className="btn-secondary text-xs">
            <ArrowRightLeft size={14} /> {t('Hamisha Stoo', 'Stock Transfer')}
          </button>
          <button onClick={() => setM('ws')} className="btn-secondary text-xs text-rose-700 hover:bg-rose-50 border-rose-200">
            <Trash2 size={14} /> {t('Ondoa Samaki Walioharibika', 'Write-off Spoilage')}
          </button>
        </div>
      </div>

      {/* ─── MOBILE INVENTORY VIEW (Screens 9–10 exact balance) ─── */}
      <div className="md:hidden flex flex-col gap-3">
        {/* Segmented Rounded Pill Tabs matching Screen 9 */}
        <div className="bg-slate-200/80 p-1 rounded-full grid grid-cols-2 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('live')}
            className={`py-2.5 rounded-full transition ${
              tab === 'live' ? 'bg-[#052d56] text-white shadow-sm' : 'text-slate-600'
            }`}
          >
            {t('Muhtasari wa Stoo', 'Stock Summary')}
          </button>
          <button
            type="button"
            onClick={() => setTab('batches')}
            className={`py-2.5 rounded-full transition ${
              tab === 'batches' ? 'bg-[#052d56] text-white shadow-sm' : 'text-slate-600'
            }`}
          >
            {t('Mizigo', 'Batches')} ({s.batches.length})
          </button>
        </div>

        {/* 2-Card Summary Header matching Screen 9 */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="mobile-card flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Package size={19} />
            </div>
            <div className="min-w-0">
              <b className="text-[15.5px] font-extrabold text-slate-900 block tabular-nums">
                {f(totalAvailable)} kg
              </b>
              <span className="text-[11px] font-semibold text-slate-500 block leading-tight break-words">
                {t('Stoo Iliyopo', 'Available Stock')}
              </span>
            </div>
          </div>

          <div className="mobile-card flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#052d56] flex items-center justify-center shrink-0">
              <Warehouse size={19} />
            </div>
            <div className="min-w-0">
              <b className="text-[15.5px] font-extrabold text-slate-900 block tabular-nums">
                {s.wh.length}
              </b>
              <span className="text-[11px] font-semibold text-slate-500 block leading-tight break-words">
                {t('Vyumba Baridi', 'Warehouses')}
              </span>
            </div>
          </div>
        </div>

        {/* Mobile Quick Actions Strip */}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setM('tr')} className="btn-secondary text-xs justify-center">
            <ArrowRightLeft size={14} /> {t('Hamisha Chumba', 'Transfer')}
          </button>
          <button type="button" onClick={() => setM('ws')} className="btn-secondary text-xs justify-center text-rose-700 border-rose-200">
            <Trash2 size={14} /> {t('Rekodi Upotevu', 'Write-Off')}
          </button>
        </div>

        {tab === 'live' ? (
          <div className="mobile-card p-0 overflow-hidden">
            <div className="grid grid-cols-12 px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
              <span className="col-span-5">{t('Aina ya Samaki', 'Fish Type')}</span>
              <span className="col-span-3 text-center">{t('Daraja', 'Grade')}</span>
              <span className="col-span-4 text-right">{t('Iliyopo', 'Available')}</span>
            </div>
            <div className="divide-y divide-slate-100">
              {speciesRows.map(row => (
                <button
                  key={`${row.sp}-${row.grade}`}
                  type="button"
                  onClick={() => setViewStockRow(row)}
                  className="w-full grid grid-cols-12 items-center px-3.5 py-3 text-left hover:bg-slate-50 active:bg-slate-100 transition"
                >
                  <div className="col-span-5 flex items-center gap-2 min-w-0">
                    <FishPhoto sp={row.sp} size={34} />
                    <span className="text-xs font-bold text-slate-900 leading-tight break-words">{spLabel(row.sp)}</span>
                  </div>
                  <div className="col-span-3 text-center">
                    <span className="text-xs font-bold text-slate-700">{gradeLabel(row.grade)}</span>
                  </div>
                  <div className="col-span-4 flex items-center justify-end gap-1.5">
                    <b className="text-xs font-mono font-bold text-slate-900">{f(row.available)} kg</b>
                    <ChevronRight size={15} className="text-slate-400 shrink-0" />
                  </div>
                </button>
              ))}
              {speciesRows.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500">
                  {t('Hakuna stoo iliyopatikana.', 'No inventory records yet.')}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {[...s.batches].reverse().map(b => {
              const supObj = s.suppliers.find(x => x.id === b.sup)
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBatch(b)}
                  className="mobile-card w-full flex items-center justify-between gap-3 text-left active:scale-[0.99] transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FishPhoto sp={b.sp} size={44} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-mono font-bold">
                          {b.no}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 break-words">{W(b)}</span>
                      </div>
                      <b className="text-xs font-bold text-slate-900 block leading-snug break-words mt-0.5">
                        {spLabel(b.sp)} – {t('Daraja', 'Grade')}: {gradeLabel(b.grade)}
                      </b>
                      <span className="text-[11px] text-slate-500 block leading-snug break-words">
                        {supObj?.name || b.sup} · {b.site}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-1.5">
                    <div>
                      <b className="text-xs font-mono font-bold text-slate-900 block">{f(b.rem)} kg</b>
                      <span className="text-[10px] text-slate-400 font-mono">/ {f(b.kg)} kg</span>
                    </div>
                    <ChevronRight size={16} className="text-slate-400" />
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* ─── DESKTOP COLD ROOMS + INVENTORY TABLES (md+) ─── */}
      <div className="hidden md:flex md:flex-col md:gap-4">
        <div className="panel p-0 overflow-hidden flex flex-col md:flex-row items-center border border-slate-200">
          <div className="w-full md:w-56 h-28 shrink-0 bg-slate-900 relative">
            <img src="/photos/cold-storage.png" alt="Cold Storage Warehouse" className="w-full h-full object-cover" />
            <span className="absolute bottom-1.5 left-1.5 bg-slate-950/80 text-cyan-300 text-[10px] font-mono px-1.5 py-0.5 rounded font-bold backdrop-blur-sm">
              {t('CHUMBA BARIDI', 'SUB-ZERO COLD ROOM')}
            </span>
          </div>
          <div className="p-3.5 flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 m-0">{t('Kituo cha Kuhifadhi Baridi', 'Live Cold Room Holding Facility')} ({B?.name})</h3>
              <p className="text-xs text-slate-500 m-0 mt-0.5">
                {t('Uhifadhi wa baridi kali (-18°C) na ufuatiliaji wa joto muda wote.', 'Automated FIFO inventory rotation, blast freezer holding (-18°C), and continuous temperature data monitoring.')}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className="text-[11px] text-slate-400 uppercase font-mono block">{t('Jumla Iliyopo', 'Total In Holding')}</span>
                <b className="text-base font-mono text-blue-900">{f(totalAvailable)} kg</b>
              </div>
              <div className="text-right border-l pl-3 border-slate-200">
                <span className="text-[11px] text-slate-400 uppercase font-mono block">{t('Thamani ya Stoo', 'Stock Value')}</span>
                <b className="text-base font-mono text-emerald-800">{tzs(totalValuation)}</b>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {s.wh.map((w, i) => {
            const roomStock = live.filter(b => W(b) === w).reduce((sum, b) => sum + b.rem, 0)
            const temps = ['1.2°C', '2.5°C', '-18.4°C']
            return (
              <div key={w} className="panel p-4 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Warehouse size={16} className="text-blue-700" /> {w}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                    <Thermometer size={12} /> {temps[i] || '2.0°C'}
                  </span>
                </div>
                <div>
                  <span className="text-2xl font-bold font-mono text-slate-900">{f(roomStock)} kg</span>
                  <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                    <div className="bg-blue-600 h-full rounded-full" style={{ width: `${Math.min(100, Math.round((roomStock / 4000) * 100))}%` }} />
                  </div>
                </div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>{t('Uwezo', 'Capacity')}: 4,000 kg</span>
                  <span>{Math.round((roomStock / 4000) * 100)}% {t('imetumika', 'utilized')}</span>
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setTab('live')}
            className={`pb-3 px-2 text-xs font-bold border-b-2 whitespace-nowrap shrink-0 transition ${tab === 'live' ? 'border-blue-700 text-blue-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {t('Jedwali la Stoo ya Sasa', 'Live Inventory Matrix')} ({speciesRows.length} {t('Aina', 'Categories')})
          </button>
          <button
            onClick={() => setTab('batches')}
            className={`pb-3 px-2 text-xs font-bold border-b-2 whitespace-nowrap shrink-0 transition ${tab === 'batches' ? 'border-blue-700 text-blue-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {t('Mizigo Iliyopo & Ufuatiliaji', 'Active Batches & Lot Traceability')} ({live.length})
          </button>
        </div>

        {tab === 'live' ? (
          <div className="panel p-0 overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 m-0">{t('Jedwali la Stoo ya Samaki', 'Live Seafood Inventory Table')}</h3>
                <p className="text-xs text-slate-500 m-0">{t('Uwiano wa moja kwa moja wa Samaki Waliopokelewa, Waliouzwa, na Waliopo Stoo', 'Real-time reconciliation of Received, Dispatched, and On-Hand Fish')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                <span>{t('Jumla Iliyopo', 'Total Available')}: <strong>{f(totalAvailable)} kg</strong></span>
                <span>{t('Thamani', 'Valuation')}: <strong className="text-emerald-700">{tzs(totalValuation)}</strong></span>
              </div>
            </div>

            {/* Mobile Live Inventory Cards */}
            <div className="md:hidden p-3 flex flex-col gap-2.5 bg-slate-50/40">
              {speciesRows.map(row => (
                <div key={`mob-${row.sp}-${row.grade}`} className="mobile-card flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FishPhoto sp={row.sp} size={40} />
                      <div className="min-w-0">
                        <b className="text-sm text-slate-900 block leading-snug break-words">{spLabel(row.sp)}</b>
                        <span className="text-[11px] font-semibold text-blue-800">{t('Daraja', 'Grade')}: {gradeLabel(row.grade)}</span>
                      </div>
                    </div>
                    <Badge variant={row.available > 0 ? 'green' : 'neutral'}>
                      {row.available > 0 ? t('Ipo Stoo', 'In Stock') : t('Imeisha', 'Depleted')}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div>
                      <span className="text-[10px] text-slate-500 block">{t('Waliopo Stoo', 'Available')}</span>
                      <b className="font-mono text-emerald-700 tabular-nums">{f(row.available)} kg</b>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-500 block">{t('Thamani', 'Est. Value')}</span>
                      <b className="font-mono text-slate-900 tabular-nums">{tzs(row.valuation)}</b>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">{t('Waliopokelewa', 'Received')}</span>
                      <span className="font-mono text-slate-700 tabular-nums">{f(row.received)} kg</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-500 block">{t('Waliouzwa', 'Sold')}</span>
                      <span className="font-mono text-slate-700 tabular-nums">{f(row.sold)} kg</span>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <ViewBtn onClick={() => setViewStockRow(row)} />
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block p-1.5 bg-slate-50/30 min-w-0">
              <DataTable
                data={speciesRows}
                getRowId={r => `${r.sp}-${r.grade}`}
                filterTitle={t('Vichujio vya Stoo', 'Filters')}
                filterSubtitle={t('Chuja samaki kwa aina, daraja na upatikanaji', 'Search and filter cold room inventory')}
                searchPlaceholder={t('Tafuta aina ya samaki au daraja...', 'Search species or grade...')}
                searchAccessor={r => `${spLabel(r.sp)} ${gradeLabel(r.grade)}`}
                filters={[
                  {
                    key: 'grade',
                    label: t('Daraja Zote', 'All Grades'),
                    options: ['Large', 'Medium', 'Small'].map(g => ({ value: g, label: gradeLabel(g) })),
                  },
                  {
                    key: 'status',
                    label: t('Hali Zote', 'All Status'),
                    accessor: r => (r.available > 0 ? 'in_stock' : 'depleted'),
                    options: [
                      { value: 'in_stock', label: t('Ipo Stoo', 'In Stock') },
                      { value: 'depleted', label: t('Imeisha', 'Depleted') },
                    ],
                  },
                ]}
                onRowClick={row => setViewStockRow(row)}
                columns={[
                  {
                    id: 'species',
                    header: t('Aina ya Samaki', 'Fish Species'),
                    accessorFn: r => spLabel(r.sp),
                    cell: ({ row }) => (
                      <div className="flex items-center gap-2.5">
                        <FishPhoto sp={row.original.sp} size={36} />
                        <b className="text-slate-900">{spLabel(row.original.sp)}</b>
                      </div>
                    ),
                  },
                  {
                    id: 'grade',
                    header: t('Daraja', 'Grade'),
                    accessorKey: 'grade',
                    cell: ({ row }) => <Badge variant="blue">{t('Daraja', 'Grade')}: {gradeLabel(row.original.grade)}</Badge>,
                  },
                  {
                    id: 'received',
                    header: t('Waliopokelewa (Jumla)', 'Received (Total)'),
                    accessorKey: 'received',
                    cell: ({ row }) => <span className="font-mono text-slate-700">{f(row.original.received)} kg</span>,
                  },
                  {
                    id: 'sold',
                    header: t('Waliouzwa Viwandani', 'Sold to Factories'),
                    accessorKey: 'sold',
                    cell: ({ row }) => <span className="font-mono text-slate-700">{f(row.original.sold)} kg</span>,
                  },
                  {
                    id: 'available',
                    header: t('Waliopo Stoo Sasa', 'Available On Hand'),
                    accessorKey: 'available',
                    cell: ({ row }) => <b className="font-mono text-emerald-700 text-sm">{f(row.original.available)} kg</b>,
                  },
                  {
                    id: 'valuation',
                    header: t('Thamani', 'Est. Value'),
                    accessorKey: 'valuation',
                    cell: ({ row }) => <b className="font-mono text-slate-900">{tzs(row.original.valuation)}</b>,
                  },
                  {
                    id: 'status',
                    header: t('Hali', 'Status'),
                    accessorFn: r => (r.available > 0 ? 'In Stock' : 'Depleted'),
                    cell: ({ row }) => (
                      <Badge variant={row.original.available > 0 ? 'green' : 'neutral'}>
                        {row.original.available > 0 ? t('Ipo Stoo', 'In Stock') : t('Imeisha', 'Depleted')}
                      </Badge>
                    ),
                  },
                  {
                    id: 'actions',
                    header: t('Vitendo', 'Actions'),
                    meta: { align: 'right' },
                    cell: ({ row }) => (
                      <div className="flex justify-end">
                        <TableViewBtn onClick={() => setViewStockRow(row.original)} />
                      </div>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        ) : (
          <div className="panel p-0 overflow-hidden">
            {/* Mobile Batches Cards */}
            <div className="md:hidden p-3 flex flex-col gap-2.5 bg-slate-50/40">
              {[...s.batches].reverse().map(b => {
                const supObj = s.suppliers.find(x => x.id === b.sup)
                const unitLanded = landed(s, b)
                return (
                  <div key={`mob-b-${b.id}`} className="mobile-card flex flex-col gap-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FishPhoto sp={b.sp} size={38} />
                        <div className="min-w-0">
                          <b className="text-sm text-slate-900 block leading-snug break-words">{spLabel(b.sp)} · {t('Daraja', 'Grade')}: {gradeLabel(b.grade)}</b>
                          <span className="text-[11px] font-mono text-blue-700 block break-words">{b.no} · {b.site}</span>
                        </div>
                      </div>
                      <Badge variant={b.rem > 0 ? 'green' : 'neutral'}>{f(b.rem)} kg</Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-500 block">{t('Mvuvi & Ghala', 'Supplier & Room')}</span>
                        <b className="text-slate-800 block break-words">{supObj?.name || b.sup}</b>
                        <span className="text-[10.5px] text-slate-500 block break-words">{W(b)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block">{t('Salio / Gharama', 'Balance / Cost')}</span>
                        <b className="font-mono text-slate-900 tabular-nums block">{f(b.rem)} / {f(b.kg)} kg</b>
                        <span className="text-[10.5px] font-mono text-emerald-700 tabular-nums">{tzs(unitLanded)}/kg</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <ViewBtn onClick={() => setSelectedBatch(b)} />
                      <button onClick={() => setTraceBatch(b)} className="btn-secondary text-xs px-3 py-1.5">
                        <QrCode size={13} /> {t('Fuatilia & QR', 'Trace & QR')}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="hidden md:block p-1.5 bg-slate-50/30 min-w-0">
              <DataTable
                data={[...s.batches].reverse()}
                filterTitle={t('Vichujio vya Mizigo', 'Filters')}
                filterSubtitle={t('Tafuta mizigo iliyopo kwenye vyumba baridi', 'Search and filter active cold room batches')}
                searchPlaceholder={t('Tafuta namba ya mzigo, samaki au mvuvi...', 'Search batch #, species, supplier...')}
                searchAccessor={b => `${b.no} ${b.pur} ${spLabel(b.sp)} ${s.suppliers.find(x => x.id === b.sup)?.name || b.sup} ${W(b)}`}
                filters={[
                  {
                    key: 'wh',
                    label: t('Vyumba Vyote', 'All Cold Rooms'),
                    accessor: b => W(b),
                    options: s.wh || [],
                  },
                ]}
                toggle={{
                  label: t('Iliyobaki > 0 kg pekee', 'Available stock > 0 kg'),
                  predicate: b => b.rem > 0,
                }}
                onRowClick={b => setSelectedBatch(b)}
                columns={[
                  {
                    id: 'no',
                    header: t('Namba ya Mzigo', 'Batch Number'),
                    accessorKey: 'no',
                    cell: ({ row }) => (
                      <div className="flex flex-col">
                        <TableCode onClick={() => setSelectedBatch(row.original)}>{row.original.no}</TableCode>
                        <small className="text-slate-400 font-mono text-[11px]">{row.original.pur}</small>
                      </div>
                    ),
                  },
                  {
                    id: 'species',
                    header: t('Samaki & Daraja', 'Species & Grade'),
                    accessorFn: b => spLabel(b.sp),
                    cell: ({ row }) => (
                      <div className="flex items-center gap-2">
                        <FishPhoto sp={row.original.sp} size={30} />
                        <TableStack title={spLabel(row.original.sp)} sub={`${t('Daraja', 'Grade')}: ${gradeLabel(row.original.grade)}`} />
                      </div>
                    ),
                  },
                  {
                    id: 'sup',
                    header: t('Mwalo & Mvuvi', 'Origin & Supplier'),
                    accessorFn: b => s.suppliers.find(x => x.id === b.sup)?.name || b.sup,
                    cell: ({ row }) => (
                      <TableStack title={s.suppliers.find(x => x.id === row.original.sup)?.name || row.original.sup} sub={row.original.site} />
                    ),
                  },
                  {
                    id: 'room',
                    header: t('Chumba cha Baridi', 'Cold Room'),
                    accessorFn: b => W(b),
                    cell: ({ row }) => (
                      <span className="text-xs text-slate-700 font-medium inline-flex items-center gap-1">
                        <Warehouse size={12} className="text-blue-600 shrink-0" /> {W(row.original)}
                      </span>
                    ),
                  },
                  {
                    id: 'rem',
                    header: t('Salio la Stoo', 'Stock Balance'),
                    accessorKey: 'rem',
                    cell: ({ row }) => {
                      const b = row.original
                      return (
                        <div>
                          <b className="font-mono text-slate-900 text-sm">{f(b.rem)} / {f(b.kg)} kg</b>
                          <div className="w-24 bg-slate-100 rounded-full h-1 mt-1 overflow-hidden">
                            <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${Math.round((b.rem / (b.kg || 1)) * 100)}%` }} />
                          </div>
                        </div>
                      )
                    },
                  },
                  {
                    id: 'landed',
                    header: t('Gharama kwa Kilo', 'Landed Cost'),
                    accessorFn: b => landed(s, b),
                    cell: ({ row }) => {
                      const b = row.original
                      return <TableStack mono title={`${tzs(landed(s, b))}/kg`} sub={`${t('Samaki', 'Fish')}: ${tzs(b.price)}`} />
                    },
                  },
                  {
                    id: 'actions',
                    header: t('Vitendo', 'Actions'),
                    meta: { align: 'right' },
                    cell: ({ row }) => {
                      const b = row.original
                      return (
                        <div className="flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
                          <TableViewBtn onClick={() => setSelectedBatch(b)} />
                          <button type="button" onClick={() => setTraceBatch(b)} className="btn-secondary text-xs px-2.5 py-1">
                            <QrCode size={13} /> {t('Fuatilia & QR', 'Trace & QR')}
                          </button>
                        </div>
                      )
                    },
                  },
                ]}
              />
            </div>
          </div>
        )}
      </div>

      {/* ─── Screen 10 Batch Details Sheet/Modal ─── */}
      {selectedBatch && (() => {
        const supObj = s.suppliers.find(x => x.id === selectedBatch.sup)
        const photoSrc = FISH_PHOTOS[selectedBatch.sp] || '/fish/nile-perch.jpg'
        return (
          <Modal
            title={t('Maelezo ya Mzigo', 'Batch Details')}
            subtitle={`${selectedBatch.no} · ${spLabel(selectedBatch.sp)}`}
            onClose={() => setSelectedBatch(null)}
            maxWidth="max-w-lg"
          >
            <div className="flex flex-col gap-3.5">
              <div className="rounded-2xl overflow-hidden border border-slate-200 h-36 bg-slate-100">
                <img src={photoSrc} alt={selectedBatch.sp} className="w-full h-full object-cover" />
              </div>

              <div>
                <span className="inline-block px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-mono font-bold">
                  {selectedBatch.no}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900 mt-1.5 mb-0">
                  {spLabel(selectedBatch.sp)} – {t('Daraja', 'Grade')}: {gradeLabel(selectedBatch.grade)}
                </h3>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl divide-y divide-slate-200/80 text-xs">
                {[
                  [t('Namba ya Mzigo', 'Batch No.'), selectedBatch.no, true],
                  [t('Msambazaji', 'Supplier'), `${supObj?.name || selectedBatch.sup}${supObj?.no ? ` (${supObj.no})` : ''}`],
                  [t('Kiasi Kilichopokelewa', 'Received Quantity'), `${f(selectedBatch.kg)} kg`, true],
                  [t('Kiasi Kilichopo', 'Available Quantity'), `${f(selectedBatch.rem)} kg`, true],
                  [t('Mwalo', 'Landing Site'), selectedBatch.site],
                  [t('Chumba cha Baridi', 'Warehouse'), W(selectedBatch)],
                  [t('Tarehe ya Kupokelewa', 'Received Date'), selectedBatch.date],
                ].map(([label, val, mono]) => (
                  <div key={label} className="flex items-center justify-between px-3.5 py-2.5 gap-3">
                    <span className="text-slate-500 font-medium">{label}</span>
                    <b className={`text-slate-900 text-right ${mono ? 'font-mono' : ''}`}>{val}</b>
                  </div>
                ))}
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-slate-500 font-medium">{t('Hali', 'Status')}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                    {selectedBatch.st === 'accepted' && selectedBatch.rem > 0
                      ? t('Inapatikana', 'Available')
                      : selectedBatch.st === 'pending'
                        ? t('Inasubiri QC', 'Pending QC')
                        : t('Imekwisha', 'Depleted')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={selectedBatch.st !== 'accepted' || selectedBatch.rem <= 0}
                  onClick={() => openTransferForBatch(selectedBatch)}
                  className="btn-secondary justify-center font-bold"
                >
                  <ArrowRightLeft size={15} /> {t('Hamisha', 'Transfer')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const b = selectedBatch
                    setSelectedBatch(null)
                    if (go) go('sales')
                    else setTraceBatch(b)
                  }}
                  className="btn-secondary justify-center font-bold text-[#052d56] border-blue-200 bg-blue-50/70"
                >
                  <Truck size={15} /> {t('Tuma / Uza', 'Dispatch')}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const b = selectedBatch
                  setSelectedBatch(null)
                  setTraceBatch(b)
                }}
                className="btn-primary w-full justify-center"
              >
                <QrCode size={15} /> {t('Angalia Ufuatiliaji wa QR', 'View GS1 QR Traceability')}
              </button>
            </div>
          </Modal>
        )
      })()}

      {viewStockRow && (
        <DetailModal
          title={`${t('Taarifa za Stoo:', 'Stock Details:')} ${spLabel(viewStockRow.sp)} (${t('Daraja', 'Grade')}: ${gradeLabel(viewStockRow.grade)})`}
          subtitle={t('Muhtasari wa mizigo iliyopokelewa, iliyouzwa na iliyobaki stoo', 'Summary of received, sold, and available cold room inventory')}
          badge={<Badge variant={viewStockRow.available > 0 ? 'green' : 'neutral'}>{viewStockRow.available > 0 ? t('Ipo Stoo', 'In Stock') : t('Imeisha', 'Depleted')}</Badge>}
          onClose={() => setViewStockRow(null)}
          fields={[
            { label: t('Aina ya Samaki', 'Fish Species'), value: spLabel(viewStockRow.sp) },
            { label: t('Daraja', 'Grade'), value: gradeLabel(viewStockRow.grade) },
            { label: t('Waliopokelewa (Jumla)', 'Total Received'), value: `${f(viewStockRow.received)} kg`, mono: true },
            { label: t('Waliouzwa Viwandani', 'Sold to Factories'), value: `${f(viewStockRow.sold)} kg`, mono: true },
            { label: t('Waliopo Stoo Sasa', 'Available On Hand'), value: `${f(viewStockRow.available)} kg`, mono: true, highlight: true },
            { label: t('Thamani ya Stoo', 'Estimated Valuation'), value: tzs(viewStockRow.valuation), mono: true, highlight: true },
          ]}
        />
      )}

      {m && (
        <Modal
          title={m === 'tr' ? t('Hamisha Mzigo Chumba cha Baridi', 'Cold Storage Stock Transfer') : t('Rekodi Samaki Walioharibika / Upotevu', 'Record Fish Spoilage / Wastage')}
          subtitle={m === 'tr' ? t('Hamisha mizigo kati ya vyumba vya baridi', 'Move batches between landing chillers and main cold storage') : t('Rekodi upotevu wa samaki walioharibika au kuyeyuka', 'Document write-offs for damaged, thawed, or rejected fish')}
          onClose={() => setM(null)}
        >
          {live.length === 0 ? (
            <p className="text-sm text-slate-500">{t('Hakuna mzigo uliopo stoo wa kuhamisha.', 'No active stock available to move.')}</p>
          ) : (
            <div className="flex flex-col gap-4">
              <Field label={t('Chagua Mzigo', 'Select Batch Lot')}>
                <select value={bid} onChange={set('b')} className="input-field font-mono">
                  {live.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.no} · {spLabel(b.sp)} ({t('Daraja', 'Grade')}: {gradeLabel(b.grade)}) · {f(b.rem)} kg ({W(b)})
                    </option>
                  ))}
                </select>
              </Field>

              {m === 'tr' ? (
                <>
                  <Field label={t('Chumba cha Baridi Unakohamishia', 'Destination Cold Room')}>
                    <select value={to} onChange={set('to')} className="input-field">
                      {s.wh.filter(w => w !== W(bb)).map(w => <option key={w}>{w}</option>)}
                    </select>
                  </Field>
                  <button
                    type="button"
                    onClick={() => {
                      a.transfer(bid, to)
                      setM(null)
                    }}
                    className="btn-primary"
                  >
                    {t('Thibitisha Uhamisho', 'Confirm Cold Room Transfer')}
                  </button>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label={t('Kilo Zilizopotea (kg)', 'Kilograms Lost (kg)')}>
                      <input
                        type="number"
                        value={d.kg}
                        onChange={set('kg')}
                        max={bb?.rem}
                        className="input-field font-mono font-bold"
                        placeholder={t('mf. 25', 'e.g. 25')}
                      />
                    </Field>
                    <Field label={t('Sababu ya Upotevu', 'Reason for Loss')}>
                      <select value={d.why} onChange={set('why')} className="input-field">
                        <option value="Cold chain temperature fluctuation">{t('Kubadilika kwa joto la baridi', 'Cold chain fluctuation')}</option>
                        <option value="Mechanical crushed crate damage">{t('Kubondeka kwenye makreti', 'Crushed crate damage')}</option>
                        <option value="Belly burst deterioration">{t('Samaki kupasuka tumbo', 'Belly burst deterioration')}</option>
                        <option value="Excessive ice thaw shrinkage">{t('Barafu kuyeyuka sana', 'Ice thaw shrinkage')}</option>
                      </select>
                    </Field>
                  </div>
                  <button
                    type="button"
                    disabled={!(+d.kg > 0 && +d.kg <= (bb?.rem || 0))}
                    onClick={() => {
                      a.waste(bid, +d.kg, d.why || 'Cold chain temperature fluctuation')
                      setM(null)
                      setD({ ...d, kg: '', why: '' })
                    }}
                    className="btn-primary bg-rose-600 hover:bg-rose-700"
                  >
                    {t('Thibitisha Upotevu', 'Confirm Write-Off Loss')}
                  </button>
                </>
              )}
            </div>
          )}
        </Modal>
      )}

      {traceBatch && <TraceabilityModal batch={traceBatch} onClose={() => setTraceBatch(null)} />}
    </div>
  )
}
