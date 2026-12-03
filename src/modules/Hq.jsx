import React, { useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  LineChart,
  Line,
  CartesianGrid
} from 'recharts'
import {
  Building2,
  TrendingUp,
  MapPin,
  Plus,
  ArrowRight,
  ShieldCheck,
  Award,
  DollarSign,
  Truck,
  Warehouse,
  Anchor
} from 'lucide-react'
import { useS, PLANS, SPECIES, supBal, cusBal, stock } from '../store'
import { Modal, Field, Badge, FishPhoto, DetailModal, ViewBtn, f, tzs } from '../ui'
import DataTable, { TableViewBtn } from '../components/DataTable'

const BRANCH_COLORS = ['#0b3a8c', '#ea580c', '#10b981', '#6366f1', '#ec4899']

const sm = (l, g) => (l || []).reduce((t, x) => t + g(x), 0)

const met = (d, from) => {
  if (!d) {
    return {
      rev: 0, cogs: 0, gp: 0, tr: 0, ex: 0, ws: 0, net: 0, mg: 0,
      bkg: 0, skg: 0, stk: 0, debt: 0, owed: 0, pend: 0
    }
  }
  const ok = x => !from || (x.date || '') >= from
  const bs = (d.batches || []).filter(ok)
  const ss = (d.sales || []).filter(ok)
  const rev = sm(ss, x => (x.kg || 0) * (x.price || 0))
  const cogs = sm(ss, x => x.cogs || 0)
  const tr = sm((d.trips || []).filter(ok), x => x.cost || 0)
  const ex = sm((d.exps || []).filter(ok), x => x.amt || 0)
  const ws = sm(d.batches || [], b => (b.waste || 0) * (b.price || 0))
  const gp = rev - cogs
  return {
    rev,
    cogs,
    gp,
    tr,
    ex,
    ws,
    net: gp - tr - ex - ws,
    mg: rev ? (gp / rev) * 100 : 0,
    bkg: sm(bs, b => b.kg || 0),
    skg: sm(ss, x => x.kg || 0),
    stk: sm(Object.values(stock(d || {})), v => v || 0),
    debt: sm(d.customers || [], c => cusBal(d, c.id)),
    owed: sm(d.suppliers || [], y => supBal(d, y.id)),
    pend: (d.batches || []).filter(b => b.st === 'pending').length
  }
}

export default function Hq({ go }) {
  const { T, x, B, t } = useS()
  const [period, setPeriod] = useState('30 days')
  const [open, setOpen] = useState(false)
  const [viewBranch, setViewBranch] = useState(null)
  const [nb, setNb] = useState({ name: '', region: 'Mwanza' })

  if (!T) {
    return (
      <div className="page-body">
        <div className="panel p-8 text-center text-slate-500">
          <Building2 size={40} className="mx-auto mb-3 text-slate-400" />
          <h3 className="text-base font-bold text-slate-800">Executive HQ Analytics</h3>
          <p className="text-xs text-slate-500 mt-1">
            Please log in with an administrator or multi-branch account to view cross-station consolidated metrics.
          </p>
        </div>
      </div>
    )
  }

  const n = period === '7 days' ? 7 : period === '30 days' ? 30 : 0
  const dAgo = days => {
    const d = new Date()
    d.setDate(d.getDate() - days)
    return d.toISOString().slice(0, 10)
  }
  const from = n ? dAgo(n) : ''
  const lim = PLANS.find(q => q.id === T?.plan)?.branches || 1
  const branches = T?.branches || []

  const rows = branches.map((b, i) => ({
    b,
    color: BRANCH_COLORS[i % 5],
    m: met(b.data, from)
  }))

  const tot = k => sm(rows, r => r.m[k])

  // Recharts comparison data
  const comparisonData = rows.map(r => ({
    name: (r.b?.name || 'Station').split(' (')[0],
    revenue: r.m.rev,
    costs: r.m.cogs + r.m.tr + r.m.ex + r.m.ws,
    netProfit: r.m.net,
    volumeKg: r.m.bkg
  }))

  return (
    <div className="page-body">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 m-0">{t('Takwimu za Makao Makuu na Matawi', 'Executive Multi-Branch Analytics')}</h2>
          <p className="text-xs text-slate-500 m-0 mt-0.5">
            {t(`Muhtasari wa matawi yote ya ${T?.name || 'Kampuni'} Ziwa Victoria na Ziwa Tanganyika.`, `Cross-branch consolidation for ${T?.name || 'Fisheries Group'} across Lake Victoria & Lake Tanganyika value chains.`)}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
          <div className="grid grid-cols-3 sm:flex bg-slate-200/80 p-0.5 rounded-lg text-xs font-semibold w-full sm:w-auto">
            {['7 days', '30 days', 'All time'].map(p => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-md text-center whitespace-nowrap transition ${period === p ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {p === '7 days' ? t('Siku 7', '7 days') : p === '30 days' ? t('Siku 30', '30 days') : t('Muda Wote', 'All time')}
              </button>
            ))}
          </div>
          <button onClick={() => setOpen(true)} className="btn-primary w-full sm:w-auto justify-center min-h-[40px] text-xs">
            <Plus size={14} /> {t('Ongeza Kituo', 'Add Station')}
          </button>
        </div>
      </div>

      {/* Group Level KPIs */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon-wrap">
            <DollarSign size={22} />
          </div>
          <div className="kpi-content">
            <small>{t('Mapato ya Kampuni Yote', 'Group Revenue')}</small>
            <b>{tzs(tot('rev'))}</b>
            <span className="kpi-sub">{t('Matawi yote yamejumuishwa', 'All branches consolidated')}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap green">
            <TrendingUp size={22} />
          </div>
          <div className="kpi-content">
            <small>{t('Faida Halisi ya Jumla', 'Consolidated Net Profit')}</small>
            <b>{tzs(tot('net'))}</b>
            <span className="kpi-sub text-emerald-600 font-semibold">{t('Baada ya usafiri na hasara', 'After logistics & losses')}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap amber">
            <Anchor size={22} />
          </div>
          <div className="kpi-content">
            <small>{t('Jumla ya Samaki Waliokusanywa', 'Total Fish Sourced')}</small>
            <b>{f(tot('bkg'))} <span className="text-xs font-sans text-slate-400">kg</span></b>
            <span className="kpi-sub">{f(tot('skg'))} kg {t('wamefikishwa', 'delivered')}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap purple">
            <Building2 size={22} />
          </div>
          <div className="kpi-content">
            <small>{t('Vituo / Mialo ya Matawi', 'Landing Branches')}</small>
            <b>{branches.length} <span className="text-xs font-sans text-slate-400">{t('vituo', 'sites')}</span></b>
            <span className="kpi-sub">{T?.plan || 'Business'} {t('Kifurushi', 'Tier')}</span>
          </div>
        </div>
      </div>

      {/* Multi-Branch Recharts Visual Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>{t('Mapato dhidi ya Gharama kwa Tawi', 'Revenue vs. Operating Costs by Branch')}</h3>
              <p>{t('Ulinganisho wa utendaji kwa TZS', 'Performance comparison in TZS')}</p>
            </div>
          </div>
          <div className="w-full h-72 min-h-[288px]">
            <ResponsiveContainer width="100%" height={280} minHeight={280}>
              <BarChart data={comparisonData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} stroke="#cbd5e1" />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} stroke="#cbd5e1" />
                <Tooltip
                  formatter={(val, name, item) => [
                    tzs(val),
                    (item?.dataKey === 'revenue' || name === 'revenue')
                      ? t('Mapato ya Mauzo', 'Sales Revenue')
                      : t('Jumla ya Gharama', 'Total Costs'),
                  ]}
                  contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name={t('Mapato ya Mauzo', 'Sales Revenue')} fill="#0b3a8c" radius={[4, 4, 0, 0]} />
                <Bar dataKey="costs" name={t('Jumla ya Gharama', 'Total Landed Costs')} fill="#ea580c" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>{t('Kiasi cha Samaki kwa Kila Tawi', 'Fish Volume Sourced by Branch')}</h3>
              <p>{t('Kilo zilizokusanywa katika kila kituo', 'Kilograms landed at each station')}</p>
            </div>
          </div>
          <div className="w-full h-72 min-h-[288px]">
            <ResponsiveContainer width="100%" height={280} minHeight={280}>
              <BarChart data={comparisonData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} stroke="#cbd5e1" />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} stroke="#cbd5e1" />
                <Tooltip
                  formatter={val => [`${f(val)} kg`, t('Kiasi Kilichokusanywa', 'Volume Sourced')]}
                  contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Bar dataKey="volumeKg" name={t('Kilo Zilizokusanywa', 'Kilograms Purchased')} fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Multi-Branch Side-by-Side Table */}
      <div className="panel p-0 overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 m-0">{t('Jedwali la Ulinganisho wa Vituo', 'Landing Station Comparison Matrix')}</h3>
            <p className="text-xs text-slate-500 m-0">{t("Bofya 'Badili Tawi' kuona taarifa za kituo husika", "Click 'Switch Branch' to navigate operational data to that specific station")}</p>
          </div>
          <span className="text-xs text-slate-500 font-semibold font-mono shrink-0">
            {t('Kituo:', 'Active:')} <strong>{B?.name || t('Vituo Vyote', 'All Stations')}</strong>
          </span>
        </div>

        {/* Mobile Station Cards */}
        <div className="md:hidden p-3 flex flex-col gap-2.5 bg-slate-50/40">
          {rows.map(r => {
            const isCurrent = B && r.b.id === B.id
            return (
              <div
                key={r.b.id}
                className={`mobile-card flex flex-col gap-2.5 ${isCurrent ? 'border-blue-300 bg-blue-50/30' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MapPin size={15} className={`shrink-0 ${isCurrent ? 'text-blue-700' : 'text-slate-400'}`} />
                    <b className="text-sm text-slate-900 leading-snug break-words">{r.b.name}</b>
                  </div>
                  {isCurrent && (
                    <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-bold shrink-0">
                      {t('SASA', 'CURRENT')}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100">
                  <div>
                    <span className="text-[11px] text-slate-400 block">{t('Mapato', 'Revenue')}</span>
                    <b className="font-mono text-slate-900">{tzs(r.m.rev)}</b>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-400 block">{t('Faida Halisi', 'Net Profit')}</span>
                    <b className={`font-mono ${r.m.net >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {tzs(r.m.net)}
                    </b>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-lg p-2 text-[11px]">
                  <div className="min-w-0">
                    <span className="text-slate-400 block leading-tight break-words">{t('Manunuzi', 'Bought')}</span>
                    <b className="font-mono text-slate-800 block break-words tabular-nums">{f(r.m.bkg)} kg</b>
                  </div>
                  <div className="min-w-0">
                    <span className="text-slate-400 block leading-tight break-words">{t('Mauzo', 'Sold')}</span>
                    <b className="font-mono text-slate-800 block break-words tabular-nums">{f(r.m.skg)} kg</b>
                  </div>
                  <div className="min-w-0">
                    <span className="text-slate-400 block leading-tight break-words">{t('Stoo', 'Stock')}</span>
                    <b className="font-mono text-blue-800 block break-words tabular-nums">{f(r.m.stk)} kg</b>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100">
                  <ViewBtn onClick={() => setViewBranch(r)} />
                  {!isCurrent ? (
                    <button
                      onClick={() => {
                        x.switchBranch(r.b.id)
                        go('home')
                      }}
                      className="btn-primary text-xs py-1.5 px-3 bg-blue-800 hover:bg-blue-900"
                    >
                      {t('Badili Tawi', 'Switch View')}
                    </button>
                  ) : (
                    <span className="text-xs text-blue-700 font-bold px-2">{t('Unatazama', 'Viewing')}</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Desktop Station Table */}
        <div className="hidden md:block p-1.5 bg-slate-50/30 min-w-0">
          <DataTable
            data={rows}
            getRowId={r => r.b.id}
            filterTitle={t('Ulinganisho wa Vituo', 'Landing Station Comparison')}
            filterSubtitle={t('Chuja vituo kwa jina au hali ya faida', 'Search and compare landing stations across revenue, stock, and profit')}
            searchPlaceholder={t('Tafuta jina la kituo...', 'Search landing station name...')}
            searchAccessor={r => r.b.name}
            filters={[
              {
                key: 'profitState',
                label: t('Faida', 'Profitability'),
                allLabel: t('Vituo Vyote', 'All Stations'),
                accessor: r => (r.m.net >= 0 ? t('Faida Chanya', 'Profitable') : t('Hasara', 'Loss')),
              },
            ]}
            onRowClick={r => setViewBranch(r)}
            columns={[
              {
                id: 'station',
                header: t('Kituo / Tawi', 'Branch Station'),
                accessorFn: r => r.b.name,
                cell: ({ row }) => {
                  const r = row.original
                  const isCurr = B && r.b.id === B.id
                  return (
                    <div className="flex items-center gap-1.5 min-w-[120px]">
                      <MapPin size={14} className={isCurr ? 'text-blue-700 shrink-0' : 'text-slate-400 shrink-0'} />
                      <div className="min-w-0 leading-snug">
                        <b className="text-slate-900">{r.b.name}</b>
                        {isCurr && (
                          <span className="ml-1.5 inline-block text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-bold align-middle">
                            {t('SASA', 'CURRENT')}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                },
              },
              {
                id: 'rev',
                header: t('Mapato', 'Revenue'),
                meta: { align: 'right', nowrap: true },
                accessorFn: r => r.m.rev,
                cell: ({ getValue }) => <b className="font-mono text-slate-900 tabular-nums">{tzs(getValue())}</b>,
              },
              {
                id: 'mg',
                header: t('Faida Ghafi %', 'Gross Margin'),
                meta: { align: 'right', nowrap: true },
                accessorFn: r => r.m.mg,
                cell: ({ getValue }) => <span className="font-mono font-bold text-emerald-700 tabular-nums">{getValue().toFixed(1)}%</span>,
              },
              {
                id: 'net',
                header: t('Faida Halisi', 'Net Profit'),
                meta: { align: 'right', nowrap: true },
                accessorFn: r => r.m.net,
                cell: ({ getValue }) => {
                  const v = getValue()
                  return <b className={`font-mono tabular-nums ${v >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{tzs(v)}</b>
                },
              },
              {
                id: 'bkg',
                header: t('Walionunuliwa (kg)', 'Purchased (kg)'),
                meta: { align: 'right', nowrap: true },
                accessorFn: r => r.m.bkg,
                cell: ({ getValue }) => <span className="font-mono text-slate-800 tabular-nums">{f(getValue())} kg</span>,
              },
              {
                id: 'skg',
                header: t('Waliouzwa (kg)', 'Sold (kg)'),
                meta: { align: 'right', nowrap: true },
                accessorFn: r => r.m.skg,
                cell: ({ getValue }) => <span className="font-mono text-slate-800 tabular-nums">{f(getValue())} kg</span>,
              },
              {
                id: 'stk',
                header: t('Stoo Baridi (kg)', 'Cold Stock (kg)'),
                meta: { align: 'right', nowrap: true },
                accessorFn: r => r.m.stk,
                cell: ({ getValue }) => <b className="font-mono text-blue-800 tabular-nums">{f(getValue())} kg</b>,
              },
              {
                id: 'tr',
                header: t('Usafiri', 'Transport'),
                meta: { align: 'right', nowrap: true },
                accessorFn: r => r.m.tr,
                cell: ({ getValue }) => <span className="font-mono text-slate-600 tabular-nums">{tzs(getValue())}</span>,
              },
              {
                id: 'debt',
                header: t('Madeni', 'Debts Owed'),
                meta: { align: 'right', nowrap: true },
                accessorFn: r => r.m.debt,
                cell: ({ getValue }) => <span className="font-mono text-slate-600 tabular-nums">{tzs(getValue())}</span>,
              },
              {
                id: 'actions',
                header: t('Hatua', 'Action'),
                enableSorting: false,
                meta: { align: 'right', nowrap: true },
                cell: ({ row }) => {
                  const r = row.original
                  return (
                    <div className="flex items-center justify-end gap-1.5">
                      <TableViewBtn onClick={() => setViewBranch(r)} />
                      {!B || r.b.id !== B.id ? (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation()
                            x.switchBranch(r.b.id)
                            go('home')
                          }}
                          className="btn-primary text-[11px] py-1 px-2 bg-blue-800 hover:bg-blue-900"
                        >
                          {t('Badili Tawi', 'Switch View')}
                        </button>
                      ) : (
                        <span className="text-xs text-blue-700 font-bold">{t('Unatazama', 'Viewing')}</span>
                      )}
                    </div>
                  )
                },
              },
            ]}
          />
        </div>
      </div>

      {viewBranch && (
        <DetailModal
          title={`${t('Taarifa za Kituo:', 'Station Details:')} ${viewBranch.b.name}`}
          subtitle={t('Muhtasari wa utendaji, mapato, stoo baridi na madeni ya kituo', 'Station operational performance, revenue, cold stock, and debts')}
          badge={
            <Badge variant={viewBranch.m.net >= 0 ? 'green' : 'red'}>
              {viewBranch.m.net >= 0 ? t('Faida Chanya', 'Profitable') : t('Hasara', 'Loss')}
            </Badge>
          }
          onClose={() => setViewBranch(null)}
          fields={[
            { label: t('Jina la Kituo / Mwalo', 'Station Name'), value: viewBranch.b.name },
            { label: t('Mapato ya Mauzo', 'Sales Revenue'), value: tzs(viewBranch.m.rev), mono: true, highlight: true },
            { label: t('Faida Ghafi %', 'Gross Margin %'), value: `${viewBranch.m.mg.toFixed(1)}%`, mono: true },
            { label: t('Faida Halisi', 'Net Profit'), value: tzs(viewBranch.m.net), mono: true },
            { label: t('Samaki Walionunuliwa', 'Fish Purchased'), value: `${f(viewBranch.m.bkg)} kg`, mono: true },
            { label: t('Samaki Waliouzwa', 'Fish Sold'), value: `${f(viewBranch.m.skg)} kg`, mono: true },
            { label: t('Stoo Baridi Iliyopo', 'Cold Room Stock'), value: `${f(viewBranch.m.stk)} kg`, mono: true },
            { label: t('Gharama za Usafiri', 'Transport Cost'), value: tzs(viewBranch.m.tr), mono: true },
            { label: t('Madeni ya Wavuvi', 'Fishermen Debts'), value: tzs(viewBranch.m.debt), mono: true },
          ]}
          actions={
            (!B || viewBranch.b.id !== B.id) && (
              <button
                type="button"
                onClick={() => {
                  const id = viewBranch.b.id
                  setViewBranch(null)
                  x.switchBranch(id)
                  go('home')
                }}
                className="btn-primary text-xs"
              >
                {t('Badili kwenda Kituo Hiki', 'Switch to This Station')}
              </button>
            )
          }
        />
      )}

      {/* Add Branch Modal */}
      {open && (
        <Modal
          title={t('Ongeza Kituo Kipya cha Mwalo', 'Add New Landing Station Branch')}
          subtitle={t(`Kifurushi chako cha ${T.plan} kinaruhusu hadi vituo ${lim}.`, `Your ${T.plan} plan allows up to ${lim} stations.`)}
          onClose={() => setOpen(false)}
        >
          {T.branches.length >= lim ? (
            <p className="text-sm text-rose-700">
              {t('Umefikia kikomo cha vituo kwa kifurushi chako. Tafadhali pandisha daraja.', 'Station limit reached for your current subscription. Please upgrade to Business or Enterprise.')}
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              <Field label={t('Jina la Kituo / Mwalo', 'Landing Station Name')}>
                <input
                  type="text"
                  placeholder={t('mf. Kituo cha Bukoba Kemondo Bay', 'e.g. Bukoba Kemondo Bay Station')}
                  value={nb.name}
                  onChange={e => setNb({ ...nb, name: e.target.value })}
                  className="input-field"
                />
              </Field>

              <Field label={t('Mkoa / Eneo', 'Region / Location')}>
                <select
                  value={nb.region}
                  onChange={e => setNb({ ...nb, region: e.target.value })}
                  className="input-field"
                >
                  <option value="Mwanza">Mwanza ({t('Ziwa Victoria', 'Lake Victoria')})</option>
                  <option value="Kigoma">Kigoma ({t('Ziwa Tanganyika', 'Lake Tanganyika')})</option>
                  <option value="Musoma">Musoma ({t('Mkoa wa Mara', 'Mara Region')})</option>
                  <option value="Kagera">Kagera / Bukoba</option>
                  <option value="Dar es Salaam">Dar es Salaam ({t('Bandari ya Bahari', 'Marine Port')})</option>
                </select>
              </Field>

              <button
                type="button"
                disabled={!nb.name}
                onClick={() => {
                  x.addBranch(nb.name, nb.region)
                  setOpen(false)
                  setNb({ name: '', region: 'Mwanza' })
                }}
                className="btn-primary mt-2"
              >
                {t('Sajili Kituo', 'Create Station')}
              </button>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
