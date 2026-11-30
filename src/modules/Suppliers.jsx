import React, { useState, useEffect, useMemo } from 'react'
import {
  Users,
  Anchor,
  MapPin,
  FileText,
  DollarSign,
  Plus,
  Search,
  ShieldCheck,
  CreditCard,
  RefreshCw,
  SlidersHorizontal,
  Ship,
  ExternalLink
} from 'lucide-react'
import { useS, SITES, getAllLandingSites, supBal, supAccountStatement, supPurchaseStatus, batchDeduction, tot } from '../store'
import { Modal, Field, Badge, ViewBtn, f, tzs } from '../ui'
import DataTable, { TableCode, TableStack, TableViewBtn } from '../components/DataTable'

export default function Suppliers({ go }) {
  const { s, a, x, t, spLabel, catLabel, T } = useS()
  const allLandingSites = useMemo(() => getAllLandingSites(s, T), [s, T])
  const [open, setOpen] = useState(false)
  const [viewSup, setViewSup] = useState(null)
  const [paySup, setPaySup] = useState(null)
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('all')
  const [showMobileFilter, setShowMobileFilter] = useState(false)
  const [sourceType, setSourceType] = useState('independent')
  const [payForm, setPayForm] = useState({ amt: '', m: 'M-Pesa (Mobile Money)' })
  const [refreshing, setRefreshing] = useState(false)
  const [siteMode, setSiteMode] = useState('existing')
  const [boatMode, setBoatMode] = useState('new')
  const [d, setD] = useState({
    name: '',
    phone: '',
    site: SITES[0] || 'Mwanza (Kirumba Mwaloni)',
    cat: 'Independent Fisherman',
    source_type: 'independent',
    boat: '',
    nida: '',
    contactPerson: '',
  })

  useEffect(() => {
    const onQuickAdd = e => {
      if (e.detail?.tab === 'suppliers') setOpen(true)
    }
    window.addEventListener('aquacatch:quick-add', onQuickAdd)
    return () => window.removeEventListener('aquacatch:quick-add', onQuickAdd)
  }, [])

  const totalKg = s.batches.reduce((sum, b) => sum + b.kg, 0)
  const totalDebt = s.suppliers.reduce((sum, item) => sum + supBal(s, item.id), 0)

  const getSourceType = sup => {
    if (sup.source_type) return sup.source_type
    const c = (sup.cat || '').toLowerCase()
    if (c.includes('company') || c.includes('internal')) return 'internal'
    if (c.includes('dealer') || c.includes('middleman') || c.includes('agent') || c.includes('dalali')) return 'trader'
    if (c.includes('group') || c.includes('bmu') || c.includes('farm') || c.includes('business')) return 'company'
    return 'independent'
  }

  const shortSourceLabel = sup => {
    const st = getSourceType(sup)
    if (st === 'internal') return t('Kampuni', 'Company')
    if (st === 'company') return t('Kikundi', 'Group')
    if (st === 'trader') return t('Wakala', 'Agent')
    return t('Mvuvi', 'Fisherman')
  }

  const filteredSuppliers = s.suppliers.filter(item => {
    const q = search.toLowerCase()
    const matchesSearch =
      item.name.toLowerCase().includes(q) ||
      (item.no || '').toLowerCase().includes(q) ||
      (item.site || '').toLowerCase().includes(q) ||
      (item.boat || '').toLowerCase().includes(q)

    const st = getSourceType(item)
    const matchesCat =
      catFilter === 'all' ||
      (catFilter === 'internal' && st === 'internal') ||
      (catFilter === 'independent' && st === 'independent') ||
      (catFilter === 'company' && st === 'company') ||
      (catFilter === 'trader' && st === 'trader')

    return matchesSearch && matchesCat
  })

  const handlePay = () => {
    if (!paySup) return
    const value = Math.min(+payForm.amt || 0, Math.max(0, supBal(s, paySup.id)))
    if (!(value > 0)) return
    a.pay(paySup.id, value, payForm.m)
    setPaySup(null)
    setPayForm({ amt: '', m: 'M-Pesa (Mobile Money)' })
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try { await x.refreshSession() } finally { setRefreshing(false) }
  }

  return (
    <div className="page-body">
      {/* Desktop Control Hub & Header */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-900 text-white rounded-xl shadow-sm mb-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1.5 pl-1">
            <Users size={14} /> {t('Kituo Kikuu:', 'Control Hub:')}
          </span>
          <div className="flex items-center gap-1 text-xs">
            <span className="px-2.5 py-1 rounded-md bg-blue-600 text-white font-bold">
              {t('1. Wasambazaji', '1. Suppliers')}
            </span>
            <button
              type="button"
              onClick={() => go?.('fleet')}
              className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
            >
              {t('2. Boti & Ramani', '2. Boats & Map')}
            </button>
            <button
              type="button"
              onClick={() => go?.('crew')}
              className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
            >
              {t('3. Wavuvi & Wahudumu', '3. Crew & Accounts')}
            </button>
            <button
              type="button"
              onClick={() => go?.('buy')}
              className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
            >
              {t('4. Manunuzi & Mizani', '4. Procurement')}
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleRefresh} disabled={refreshing} className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5">
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? t('Inasasisha...', 'Refreshing...') : t('Sasisha', 'Refresh')}
          </button>
          <button onClick={() => setOpen(true)} className="btn-primary text-xs py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500">
            <Plus size={14} /> {t('Sajili Chanzo Kipya', 'Register Fish Source')}
          </button>
        </div>
      </div>

      <div className="hidden md:flex md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 m-0">{t('Wavuvi na Wasambazaji', 'Fishermen & Supplier Management')}</h2>
          <p className="text-xs text-slate-500 m-0 mt-0.5">
            {t('Daftari la wavuvi, mikataba ya BMU, historia ya samaki walioletwa, na madeni.', 'Digital supplier registry, landing site BMU agreements, historical deliveries, and debt tracking.')}
          </p>
        </div>
        <button onClick={() => setOpen(true)} className="btn-primary">
          <Plus size={16} /> {t('Sajili Mvuvi / BMU Mpya', 'Register New Supplier / BMU')}
        </button>
      </div>

      {/* Desktop KPI Cards */}
      <div className="hidden md:grid kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon-wrap"><Users size={22} /></div>
          <div className="kpi-content">
            <small>{t('Wavuvi Waliosajiliwa', 'Active Registered Suppliers')}</small>
            <b>{s.suppliers.length} <span className="text-xs font-sans text-slate-400">{t('wavuvi', 'fishers')}</span></b>
            <span className="kpi-sub">{t('Ziwa Victoria & Tanganyika', 'Lake Victoria & Tanganyika')}</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon-wrap amber"><Anchor size={22} /></div>
          <div className="kpi-content">
            <small>{t('Jumla ya Samaki Walioletwa', 'Total Fish Sourced')}</small>
            <b>{f(totalKg)} <span className="text-xs font-sans text-slate-400">kg</span></b>
            <span className="kpi-sub">{t('Katika mialo yote', 'Across landing stations')}</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon-wrap green"><DollarSign size={22} /></div>
          <div className="kpi-content">
            <small>{t('Jumla ya Madeni ya Wavuvi', 'Outstanding Balances')}</small>
            <b className="text-rose-700">{tzs(totalDebt)}</b>
            <span className="kpi-sub">{t('Yanayosubiri malipo', 'Pending disbursement')}</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon-wrap purple"><ShieldCheck size={22} /></div>
          <div className="kpi-content">
            <small>{t('Uzingatiaji wa Sheria za BMU', 'BMU Agreement Compliance')}</small>
            <b>98.4%</b>
            <span className="kpi-sub">{t('Zana halali za uvuvi', 'Verified legal fishing gear')}</span>
          </div>
        </div>
      </div>

      {/* ─── SEARCH + FILTER CHIPS (Screen 4 Mobile) ─── */}
      <div className="flex md:hidden flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder={t('Tafuta mvuvi au msambazaji...', 'Search suppliers...')}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="input-field !pl-10 rounded-2xl md:rounded-xl"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowMobileFilter(v => !v)}
            aria-label="Filter options"
            className="md:hidden w-11 h-11 rounded-2xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0"
          >
            <SlidersHorizontal size={17} />
          </button>
        </div>

        {/* Category Chips matching Screen 4 */}
        <div className={`flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 text-xs ${showMobileFilter ? '' : ''}`}>
          {[
            { id: 'all', mobile: t('Wote', 'All'), desktop: t('Wasambazaji Wote', 'All Sources') },
            { id: 'independent', mobile: t('Wavuvi', 'Fishermen'), desktop: t('02 · Wavuvi Huru', '02 · Independent') },
            { id: 'company', mobile: t('Vikundi', 'Group'), desktop: t('03 · Kampuni za Uvuvi', '03 · Fishing Companies') },
            { id: 'trader', mobile: t('Wakala', 'Agent'), desktop: t('04 · Madalali & Mawakala', '04 · Traders & Agents') },
            { id: 'internal', mobile: t('Kampuni', 'Company'), desktop: t('01 · Wavuvi wa Kampuni', '01 · Company-managed') },
          ].map(chip => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setCatFilter(chip.id)}
              className={`px-3.5 py-2 md:py-1.5 rounded-full md:rounded-lg font-semibold whitespace-nowrap transition-colors shrink-0 ${
                catFilter === chip.id
                  ? 'bg-[#052d56] text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span className="md:hidden">{chip.mobile}</span>
              <span className="hidden md:inline">{chip.desktop}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ─── MOBILE SUPPLIERS CARD LIST (Screen 4 exact card balance) ─── */}
      <div className="md:hidden space-y-2.5">
        {filteredSuppliers.map(sup => {
          const supBatches = s.batches.filter(b => b.sup === sup.id)
          const supKg = supBatches.reduce((sum, b) => sum + b.kg, 0)
          const bal = supBal(s, sup.id)
          const code = sup.no || `SUP-${String(sup.id).slice(-4).toUpperCase()}`
          const initials = sup.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
          return (
            <div
              key={sup.id}
              onClick={() => setViewSup(sup)}
              className="mobile-card flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-[#e6effa] text-[#052d56] font-extrabold flex items-center justify-center text-sm border border-[#c7dbf2] shrink-0">
                  {initials || 'SP'}
                </div>
                <div className="min-w-0">
                  <b className="text-[14px] font-bold text-slate-900 block leading-snug break-words">{sup.name}</b>
                  <span className="text-[11.5px] text-slate-500 block leading-snug break-words">
                    {code} · {shortSourceLabel(sup)}
                  </span>
                  <span className="text-[11.5px] text-slate-500 block leading-snug break-words">
                    {sup.site || '-'} · <span className="font-mono font-semibold text-slate-700">{f(supKg)} kg</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                  {t('Hai', 'Active')}
                </span>
                {bal > 0 && (
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation()
                      setPaySup(sup)
                      setPayForm({ amt: String(bal), m: 'M-Pesa (Mobile Money)' })
                    }}
                    className="text-[11px] font-mono font-bold text-rose-600 hover:underline"
                  >
                    {tzs(bal)}
                  </button>
                )}
              </div>
            </div>
          )
        })}

        {filteredSuppliers.length === 0 && (
          <div className="mobile-card p-8 text-center text-xs text-slate-500">
            {t('Hakuna mvuvi au msambazaji aliyepatikana.', 'No suppliers matched your search.')}
          </div>
        )}
      </div>

      {/* ─── DESKTOP TABLE (md+) ─── */}
      <div className="hidden md:block">
        <DataTable
          data={s.suppliers}
          filterTitle={t('Vichujio vya Wasambazaji', 'Filters')}
          filterSubtitle={t('Tafuta na uchuje wavuvi, BMU, mialo na madeni', 'Search and filter suppliers, landing sites, and debt balances')}
          searchPlaceholder={t('Tafuta jina la mvuvi, namba, mwalo au boti...', 'Search by supplier name, code, landing site or boat...')}
          searchAccessor={sup => `${sup.name} ${sup.no || ''} ${sup.site || ''} ${sup.boat || ''} ${sup.phone || ''}`}
          filters={[
            {
              key: 'sourceType',
              label: t('Aina Zote', 'All Sources'),
              accessor: sup => getSourceType(sup),
              options: [
                { value: 'independent', label: t('02 · Wavuvi Huru', '02 · Independent') },
                { value: 'company', label: t('03 · Kampuni za Uvuvi', '03 · Fishing Companies') },
                { value: 'trader', label: t('04 · Madalali & Mawakala', '04 · Traders & Agents') },
                { value: 'internal', label: t('01 · Wavuvi wa Kampuni', '01 · Company-managed') },
              ],
            },
            {
              key: 'site',
              label: t('Mialo Yote', 'All Landing Sites'),
              accessor: sup => sup.site || '',
              options: allLandingSites.map(st => ({ value: st, label: st })),
            },
          ]}
          toggle={{
            label: t('Wenye madeni pekee', 'Payable balance only'),
            predicate: sup => supBal(s, sup.id) > 0,
          }}
          onRowClick={sup => setViewSup(sup)}
          columns={[
            {
              id: 'code',
              header: t('Namba #', 'Supplier #'),
              accessorFn: sup => sup.no || `SUP-${String(sup.id).slice(-4).toUpperCase()}`,
              cell: ({ row }) => {
                const sup = row.original
                const code = sup.no || `SUP-${String(sup.id).slice(-4).toUpperCase()}`
                return <TableCode onClick={() => setViewSup(sup)}>{code}</TableCode>
              },
            },
            {
              id: 'name',
              header: t('Mvuvi / Msambazaji', 'Fisherman / Supplier'),
              accessorKey: 'name',
              cell: ({ row }) => {
                const sup = row.original
                return (
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-800 font-bold flex items-center justify-center text-xs border border-blue-200 shrink-0">
                      {sup.name.slice(0, 2).toUpperCase()}
                    </div>
                    <TableStack title={sup.name} sub={sup.phone} />
                  </div>
                )
              },
            },
            {
              id: 'cat',
              header: t('Kundi & Boti', 'Category & Boat'),
              accessorFn: sup => catLabel ? catLabel(sup.cat) : sup.cat,
              cell: ({ row }) => {
                const sup = row.original
                const linkedBoat = (s.boats || []).find(bt => bt.ownerId === sup.id || bt.supId === sup.id)
                const boatLabel = linkedBoat ? `${linkedBoat.name} (${linkedBoat.regNo || linkedBoat.reg})` : (sup.boat || '—')
                return (
                  <div className="flex flex-col gap-1 items-start">
                    <Badge variant={sup.cat === 'BMU Fishing Group' ? 'blue' : 'neutral'}>
                      {catLabel ? catLabel(sup.cat) : sup.cat}
                    </Badge>
                    <span className="text-[11px] text-slate-400 font-mono">{boatLabel}</span>
                  </div>
                )
              },
            },
            {
              id: 'site',
              header: t('Mwalo', 'Landing Site'),
              accessorKey: 'site',
              cell: ({ row }) => (
                <span className="text-slate-800 flex items-center gap-1 text-xs font-medium">
                  <MapPin size={12} className="text-slate-400 shrink-0" /> {row.original.site}
                </span>
              ),
            },
            {
              id: 'supplied',
              header: t('Jumla Aliyouza', 'Total Supplied'),
              accessorFn: sup => s.batches.filter(b => b.sup === sup.id).reduce((sum, b) => sum + b.kg, 0),
              cell: ({ row }) => {
                const supBatches = s.batches.filter(b => b.sup === row.original.id)
                const supKg = supBatches.reduce((sum, b) => sum + b.kg, 0)
                return <TableStack mono title={`${f(supKg)} kg`} sub={`${supBatches.length} ${t('mizigo', 'batches')}`} />
              },
            },
            {
              id: 'account',
              header: t('Maelezo ya Akaunti', 'Account Details'),
              accessorFn: sup => supAccountStatement(s, sup.id).totalCatchValue,
              cell: ({ row }) => {
                const sup = row.original
                const stmt = supAccountStatement(s, sup.id)
                const purchaseRows = supPurchaseStatus(s, sup.id)
                const nUnpaid = purchaseRows.filter(r => r.status === 'unpaid').length
                return (
                  <TableStack
                    mono
                    title={`${t('Samaki:', 'Fish:')} ${tzs(stmt.totalCatchValue)}`}
                    sub={
                      (stmt.fuelDebt > 0 || stmt.maintDebt > 0)
                        ? `${t('Deni Mafuta/Boti:', 'Fuel/Maint:')} -${tzs(stmt.fuelDebt + stmt.maintDebt)}`
                        : `${purchaseRows.length} ${t('manunuzi', 'purchases')}${nUnpaid > 0 ? ` · ${nUnpaid} ${t('bado', 'unpaid')}` : ''}`
                    }
                  />
                )
              },
            },
            {
              id: 'balance',
              header: t('Salio Halisi', 'Net Balance'),
              accessorFn: sup => supAccountStatement(s, sup.id).netBalance,
              cell: ({ row }) => {
                const stmt = supAccountStatement(s, row.original.id)
                return (
                  <div className="flex flex-col">
                    <b className={`font-mono text-[13px] tabular-nums ${stmt.netBalance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {tzs(stmt.netBalance)}
                    </b>
                    <span className="text-[11px] text-slate-400">
                      {stmt.netBalance > 0 ? t('Anadai malipo', 'Payable') : t('Akaunti safi', 'Settled')}
                    </span>
                  </div>
                )
              },
            },
            {
              id: 'actions',
              header: t('Vitendo', 'Actions'),
              meta: { align: 'right', nowrap: true },
              cell: ({ row }) => {
                const sup = row.original
                const bal = supBal(s, sup.id)
                return (
                  <div className="flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
                    <TableViewBtn onClick={() => setViewSup(sup)} />
                    {bal > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaySup(sup)
                          setPayForm({ amt: String(bal), m: 'M-Pesa (Mobile Money)' })
                        }}
                        className="btn-primary text-xs py-1 px-2.5 bg-emerald-600 hover:bg-emerald-700"
                      >
                        <CreditCard size={12} /> {t('Lipa', 'Pay')}
                      </button>
                    )}
                  </div>
                )
              },
            },
          ]}
        />
      </div>

      {/* Register New Fish Source Modal */}
      {open && (
        <Modal
          title={t('Sajili Chanzo Kipya cha Samaki', 'Register New Fish Source')}
          subtitle={t('Chagua nani anasambaza samaki na weka taarifa zake', 'Select fish supply classification and record details')}
          onClose={() => setOpen(false)}
        >
          <div className="flex flex-col gap-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-2">
                {t('Nani anasambaza samaki? (Aina ya Chanzo)', 'Who is supplying the fish? (Source Classification)')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { id: 'internal', title: t('01 · Wavuvi wa Kampuni', '01 · Company-managed'), desc: t('Wavuvi wanaosimamiwa na kituo chenu (boti, mafuta, vifaa)', 'Fishermen managed by your fleet with company boats & fuel'), cat: 'Company-managed Fishermen' },
                  { id: 'independent', title: t('02 · Mvuvi Huru', '02 · Independent Fisher'), desc: t('Wavuvi au wamiliki wa boti wanaouza moja kwa moja', 'Independent boat owners selling directly to buying site'), cat: 'Independent Fisherman' },
                  { id: 'company', title: t('03 · Kampuni ya Uvuvi', '03 · Fishing Company'), desc: t('Kampuni au kikundi cha BMU chenye wavuvi wake', 'External fishing company or BMU cooperative supplying fish'), cat: 'Other Fishing Company / BMU' },
                  { id: 'trader', title: t('04 · Mfanyabiashara / Dalali', '04 · Trader & Agent'), desc: t('Mawakala na wakusanyaji samaki mialoni', 'Traders or middlemen collecting fish across landing points'), cat: 'Dealer / Fish Trader' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSourceType(opt.id)
                      setD(prev => ({ ...prev, cat: opt.cat, source_type: opt.id }))
                    }}
                    className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition-all ${
                      sourceType === opt.id
                        ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-500'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <b className={`text-xs block ${sourceType === opt.id ? 'text-blue-900' : 'text-slate-900'}`}>
                      {opt.title}
                    </b>
                    <span className="text-[10px] text-slate-500 mt-1 leading-snug">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <Field label={
              sourceType === 'company'
                ? t('Jina la Kampuni au Kikundi cha BMU', 'Company or BMU Group Name')
                : sourceType === 'trader'
                  ? t('Jina la Dalali / Mfanyabiashara', 'Trader / Agent Name')
                  : t('Jina Kamili la Mvuvi', 'Fisherman Full Name')
            }>
              <input
                type="text"
                placeholder={sourceType === 'company' ? 'mf. Victoria Fishery Ltd au BMU Katonga' : 'mf. Juma Ramadhani'}
                value={d.name}
                onChange={e => setD({ ...d, name: e.target.value })}
                className="input-field"
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('Namba ya Simu', 'Phone Number')}>
                <input
                  type="tel"
                  placeholder="0754 123 456"
                  value={d.phone}
                  onChange={e => setD({ ...d, phone: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>

              <Field label={t('Kitambulisho cha NIDA / TIN', 'NIDA / TIN Reg')}>
                <input
                  type="text"
                  placeholder="NIDA / TIN"
                  value={d.nida || ''}
                  onChange={e => setD({ ...d, nida: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field
                label={t('Kituo / Mwalo (BMU) *', 'Landing Site / BMU *')}
                hint={
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = siteMode === 'new' ? 'existing' : 'new'
                      setSiteMode(nextMode)
                      setD(prev => ({ ...prev, site: nextMode === 'new' ? '' : (allLandingSites[0] || SITES[0]) }))
                    }}
                    className="text-blue-700 hover:underline font-bold text-[11px]"
                  >
                    {siteMode === 'new' ? t('Chagua uliopo', 'Pick existing') : t('+ Unda Mwalo Mpya', '+ New Landing Site')}
                  </button>
                }
              >
                {siteMode === 'existing' ? (
                  <select
                    value={d.site}
                    onChange={e => {
                      if (e.target.value === '__NEW_SITE__') {
                        setSiteMode('new')
                        setD({ ...d, site: '' })
                      } else {
                        setD({ ...d, site: e.target.value })
                      }
                    }}
                    className="input-field"
                  >
                    {allLandingSites.map(siteName => <option key={siteName} value={siteName}>{siteName}</option>)}
                    <option value="__NEW_SITE__">+ {t('Unda Kituo / Mwalo Mpya...', 'Create New BMU Site...')}</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder={t('Andika jina la mwalo mpya...', 'Enter new BMU landing site...')}
                    value={d.site}
                    onChange={e => setD({ ...d, site: e.target.value })}
                    className="input-field font-semibold"
                  />
                )}
              </Field>

              <Field
                label={sourceType === 'company' ? t('Mwakilishi / Msimamizi', 'Contact Person') : t('Jina la Boti / Chombo', 'Boat Name / Reg')}
                hint={
                  sourceType !== 'company' && (s.boats || []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextMode = boatMode === 'existing' ? 'new' : 'existing'
                        setBoatMode(nextMode)
                        setD(prev => ({
                          ...prev,
                          boat: nextMode === 'existing' ? ((s.boats || [])[0]?.name || '') : '',
                        }))
                      }}
                      className="text-blue-700 hover:underline font-bold text-[11px]"
                    >
                      {boatMode === 'existing' ? t('+ Andika Boti Mpya', '+ New Boat') : t('Chagua boti iliyopo', 'Pick existing boat')}
                    </button>
                  )
                }
              >
                {sourceType === 'company' ? (
                  <input
                    type="text"
                    placeholder="mf. Hamisi (Meneja)"
                    value={d.contactPerson || ''}
                    onChange={e => setD({ ...d, contactPerson: e.target.value, boat: e.target.value })}
                    className="input-field"
                  />
                ) : boatMode === 'existing' && (s.boats || []).length > 0 ? (
                  <select
                    value={d.boat}
                    onChange={e => {
                      if (e.target.value === '__NEW_BOAT__') {
                        setBoatMode('new')
                        setD({ ...d, boat: '' })
                      } else {
                        setD({ ...d, boat: e.target.value })
                      }
                    }}
                    className="input-field font-semibold"
                  >
                    {(s.boats || []).map(b => (
                      <option key={b.id} value={b.name}>{b.name} ({b.code || b.regNo})</option>
                    ))}
                    <option value="__NEW_BOAT__">+ {t('Andika Boti Mpya...', 'New Boat...')}</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder="mf. MV Victoria 02"
                    value={d.boat}
                    onChange={e => setD({ ...d, boat: e.target.value })}
                    className="input-field"
                  />
                )}
              </Field>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setOpen(false)} className="btn-secondary justify-center">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={!d.name.trim()}
                onClick={() => {
                  a.addSup({
                    ...d,
                    name: d.name.trim(),
                    phone: d.phone.trim(),
                    site: d.site.trim() || allLandingSites[0] || SITES[0],
                    source_type: sourceType,
                  })
                  setOpen(false)
                  setSiteMode('existing')
                  setBoatMode('new')
                  setD({
                    name: '',
                    phone: '',
                    site: allLandingSites[0] || SITES[0],
                    cat: 'Independent Fisherman',
                    source_type: 'independent',
                    boat: '',
                    nida: '',
                    contactPerson: '',
                  })
                }}
                className="btn-primary justify-center"
              >
                {t('Hifadhi Chanzo', 'Save Fish Source')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Supplier Ledger & Financial Statement Modal */}
      {viewSup && (() => {
        const statement = supAccountStatement(s, viewSup.id)
        const supPayments = (s.pays || []).filter(p => p.sup === viewSup.id)
        const purchaseRows = supPurchaseStatus(s, viewSup.id)
        const supFuelIssues = (s.fuelIssues || []).filter(fl => fl.supId === viewSup.id)
        const supWorkOrders = (s.maintenanceOrders || []).filter(m => m.supId === viewSup.id)
        const supSettlements = (s.settlements || []).filter(st => st.supId === viewSup.id)
        const totalPaidCash = supPayments.reduce((sum, p) => sum + (+p.amt || 0), 0)
        const linkedBoat = (s.boats || []).find(
          bt => bt.ownerId === viewSup.id || bt.captainId === viewSup.id || bt.supId === viewSup.id
        )

        return (
          <Modal
            title={`${t('Akaunti Kamili ya Mvuvi:', 'Fisherman Account Details:')} ${viewSup.name}`}
            subtitle={`${viewSup.no || 'SUP'} · ${catLabel ? catLabel(viewSup.cat) : viewSup.cat} · ${viewSup.site} · ${viewSup.phone} · ${t('Boti:', 'Boat:')} ${linkedBoat ? `${linkedBoat.name} (${linkedBoat.code || linkedBoat.regNo || linkedBoat.reg || ''})` : (viewSup.boat || 'MV Victoria')}`}
            onClose={() => setViewSup(null)}
            maxWidth="max-w-3xl"
          >
            <div className="flex flex-col gap-4 text-xs">
              {linkedBoat && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900 text-white">
                  <div className="flex items-center gap-2">
                    <Ship size={15} className="text-sky-300" />
                    <span>
                      {t('Boti Iliyounganishwa:', 'Linked Vessel:')} <b>{linkedBoat.name}</b> ({linkedBoat.code || linkedBoat.regNo})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setViewSup(null)
                      try {
                        sessionStorage.setItem('ft_open_boat', JSON.stringify({ boatId: linkedBoat.id, tab: 'accounts' }))
                      } catch {}
                      window.dispatchEvent(new CustomEvent('aquacatch:open-boat', { detail: { boatId: linkedBoat.id, tab: 'accounts' } }))
                      go?.('fleet')
                    }}
                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold inline-flex items-center gap-1 transition"
                  >
                    {t('Fungua Wasifu wa Boti', 'Open Boat Profile')} <ExternalLink size={12} />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl text-left sm:text-center">
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block leading-tight break-words">{t('Samaki Aliyouza', 'Gross Catch')}</span>
                  <b className="font-mono text-slate-900 text-sm block break-words tabular-nums">{tzs(statement.totalCatchValue)}</b>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-amber-800 block leading-tight break-words">{t('Makato ya Deni', 'Deductions')}</span>
                  <b className="font-mono text-amber-700 text-sm block break-words tabular-nums">-{tzs(statement.totalCatchDeductions)}</b>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-blue-900 block leading-tight break-words">{t('Thamani Halisi', 'Net Payable')}</span>
                  <b className="font-mono text-blue-900 text-sm block break-words tabular-nums">{tzs(statement.totalCatchNet)}</b>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 block leading-tight break-words">{t('Amelipwa Taslimu', 'Cash Paid')}</span>
                  <b className="font-mono text-emerald-700 text-sm block break-words tabular-nums">{tzs(totalPaidCash)}</b>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-red-700 block leading-tight break-words">{t('Madeni ya Mafuta/Boti', 'Fuel/Maint Debt')}</span>
                  <b className="font-mono text-red-600 text-sm block break-words tabular-nums">-{tzs(statement.totalDebt)}</b>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-slate-700 block leading-tight break-words">{t('Salio Halisi', 'Net Balance')}</span>
                  <b className={`font-mono text-sm font-extrabold block break-words tabular-nums ${statement.netBalance >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                    {tzs(statement.netBalance)}
                  </b>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                <Badge variant="blue">{t('Samaki Wanaodaiwa', 'Fish Owed')}: {tzs(statement.fishOwed)}</Badge>
                <Badge variant="amber">{t('Mafuta', 'Fuel')}: {tzs(statement.fuelDebt)}</Badge>
                <Badge variant="amber">{t('Matengenezo', 'Maintenance')}: {tzs(statement.maintDebt)}</Badge>
                <Badge variant="neutral">{purchaseRows.length} {t('manunuzi', 'purchases')}</Badge>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center justify-between gap-2">
                  <span>{t('1. Samaki Walioletwa', '1. Fish Catch Delivered')} ({purchaseRows.length})</span>
                  <span className="text-slate-500 font-normal text-[11px]">{t('Mizani ya Mwalo', 'Landing Weighbridge')}</span>
                </h4>
                <div className="md:hidden space-y-2 max-h-60 overflow-y-auto pr-0.5">
                  {purchaseRows.map(r => {
                    const b = r.batch
                    return (
                      <div key={b.id} className="p-2.5 rounded-xl border border-slate-200 bg-white text-xs space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <b className="text-slate-900 block leading-snug break-words">{spLabel(b.sp)} · {f(b.kg)} kg</b>
                            <span className="font-mono text-[10.5px] text-blue-700 block break-words">{b.pur} · {b.no} · {b.date}</span>
                          </div>
                          <Badge variant={r.status === 'paid' ? 'green' : r.status === 'partial' ? 'amber' : 'red'}>
                            {r.status === 'paid' ? t('Imelipwa', 'Paid') : r.status === 'partial' ? t('Kiasi', 'Partial') : t('Haijalipwa', 'Unpaid')}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 bg-slate-50 rounded-lg p-1.5 text-[11px]">
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-400 block">{t('Halisi', 'Net')}</span>
                            <b className="font-mono text-slate-900 block break-words tabular-nums">{tzs(r.net)}</b>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-400 block">{t('Imelipwa', 'Paid')}</span>
                            <b className="font-mono text-emerald-700 block break-words tabular-nums">{tzs(r.paid)}</b>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-400 block">{t('Salio', 'Balance')}</span>
                            <b className={`font-mono block break-words tabular-nums ${r.balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{tzs(r.balance)}</b>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  {purchaseRows.length === 0 && (
                    <div className="p-3 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      {t('Hakuna manunuzi yaliyorekodiwa bado.', 'No purchases recorded yet.')}
                    </div>
                  )}
                </div>
                <div className="hidden md:block">
                  <DataTable
                    data={purchaseRows}
                    showFilters={false}
                    compact
                    pageSize={5}
                    getRowId={(r, i) => r.batch?.id || String(i)}
                    emptyText={t('Hakuna manunuzi yaliyorekodiwa bado.', 'No purchases recorded yet.')}
                    columns={[
                      {
                        id: 'date',
                        header: t('Tarehe', 'Date'),
                        accessorFn: r => r.batch.date,
                        cell: ({ row }) => <span className="font-mono text-xs">{row.original.batch.date}</span>,
                      },
                      {
                        id: 'pur',
                        header: t('Manunuzi / Mzigo', 'Purchase / Batch'),
                        accessorFn: r => r.batch.pur,
                        cell: ({ row }) => <TableStack mono title={<TableCode>{row.original.batch.pur}</TableCode>} sub={row.original.batch.no} />,
                      },
                      {
                        id: 'sp',
                        header: t('Aina', 'Species'),
                        accessorFn: r => spLabel(r.batch.sp),
                      },
                      {
                        id: 'kg',
                        header: t('Uzito', 'Weight'),
                        accessorFn: r => r.batch.kg,
                        cell: ({ row }) => <span className="font-mono">{f(row.original.batch.kg)} kg</span>,
                      },
                      {
                        id: 'gross',
                        header: t('Jumla', 'Gross'),
                        accessorFn: r => tot(r.batch),
                        cell: ({ row }) => <span className="font-mono">{tzs(tot(row.original.batch))}</span>,
                      },
                      {
                        id: 'deduction',
                        header: t('Makato', 'Deductions'),
                        accessorFn: r => batchDeduction(s, r.batch),
                        cell: ({ row }) => <span className="font-mono text-amber-700">-{tzs(batchDeduction(s, row.original.batch))}</span>,
                      },
                      {
                        id: 'net',
                        header: t('Halisi', 'Net'),
                        accessorKey: 'net',
                        cell: ({ row }) => <span className="font-mono font-semibold">{tzs(row.original.net)}</span>,
                      },
                      {
                        id: 'paid',
                        header: t('Imelipwa', 'Paid'),
                        accessorKey: 'paid',
                        cell: ({ row }) => <span className="font-mono text-emerald-700">{tzs(row.original.paid)}</span>,
                      },
                      {
                        id: 'balance',
                        header: t('Salio', 'Balance'),
                        accessorKey: 'balance',
                        cell: ({ row }) => (
                          <span className={`font-mono font-bold ${row.original.balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {tzs(row.original.balance)}
                          </span>
                        ),
                      },
                      {
                        id: 'status',
                        header: t('Hali', 'Status'),
                        accessorKey: 'status',
                        cell: ({ row }) => {
                          const st = row.original.status
                          return (
                            <Badge variant={st === 'paid' ? 'green' : st === 'partial' ? 'amber' : 'red'}>
                              {st === 'paid' ? t('Imelipwa', 'Paid') : st === 'partial' ? t('Kiasi', 'Partial') : t('Haijalipwa', 'Unpaid')}
                            </Badge>
                          )
                        },
                      },
                    ]}
                  />
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center justify-between gap-2">
                  <span>{t('2. Mafuta Yaliyotolewa Mwalo', '2. Dock Fuel Issues')} ({supFuelIssues.length})</span>
                  <span className="text-red-700 font-bold text-[11px]">{t('Deni:', 'Unpaid:')} {tzs(statement.fuelDebt)}</span>
                </h4>
                <div className="md:hidden space-y-2 max-h-52 overflow-y-auto pr-0.5">
                  {supFuelIssues.map(fl => (
                    <div key={fl.id} className="p-2.5 rounded-xl border border-slate-200 bg-white text-xs space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <b className="font-mono text-blue-800 block break-words">{fl.no} · {fl.litres}L</b>
                          <span className="text-[11px] text-slate-500 block leading-snug break-words">{fl.date} · {fl.boatReg || '-'} · {fl.arrangement}</span>
                        </div>
                        <b className="font-mono text-red-600 shrink-0 tabular-nums">{tzs(fl.balance)}</b>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                        <span>{t('Jumla ya Risiti', 'Voucher Total')}</span>
                        <b className="font-mono text-slate-800 tabular-nums">{tzs(fl.total)}</b>
                      </div>
                    </div>
                  ))}
                  {supFuelIssues.length === 0 && (
                    <div className="p-3 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      {t('Hakuna mafuta yaliyorekodiwa kwa mvuvi huyu.', 'No fuel issues logged for this fisherman.')}
                    </div>
                  )}
                </div>
                <div className="hidden md:block">
                  <DataTable
                    data={supFuelIssues}
                    showFilters={false}
                    compact
                    pageSize={5}
                    emptyText={t('Hakuna mafuta yaliyorekodiwa kwa mvuvi huyu.', 'No fuel issues logged for this fisherman.')}
                    columns={[
                      {
                        id: 'no',
                        header: t('Risiti #', 'Voucher #'),
                        accessorKey: 'no',
                        cell: ({ row }) => <TableCode>{row.original.no}</TableCode>,
                      },
                      { id: 'date', header: t('Tarehe', 'Date'), accessorKey: 'date' },
                      {
                        id: 'boatReg',
                        header: t('Namba ya Boti', 'Boat Reg'),
                        accessorFn: fl => fl.boatReg || '-',
                        cell: ({ row }) => <span className="font-mono">{row.original.boatReg || '-'}</span>,
                      },
                      {
                        id: 'litres',
                        header: t('Lita', 'Litres'),
                        accessorKey: 'litres',
                        cell: ({ row }) => <span className="font-mono">{row.original.litres}L</span>,
                      },
                      {
                        id: 'total',
                        header: t('Jumla', 'Total'),
                        accessorKey: 'total',
                        cell: ({ row }) => <span className="font-mono">{tzs(row.original.total)}</span>,
                      },
                      { id: 'arrangement', header: t('Utaratibu', 'Arrangement'), accessorKey: 'arrangement' },
                      {
                        id: 'balance',
                        header: t('Deni Lililobaki', 'Unpaid Debt'),
                        accessorKey: 'balance',
                        cell: ({ row }) => <span className="font-mono text-red-600 font-bold">{tzs(row.original.balance)}</span>,
                      },
                    ]}
                  />
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center justify-between gap-2">
                  <span>{t('3. Matengenezo ya Boti', '3. Marine Fleet Maintenance')} ({supWorkOrders.length})</span>
                  <span className="text-amber-800 font-bold text-[11px]">{t('Linalokatwa:', 'Recoverable:')} {tzs(statement.maintDebt)}</span>
                </h4>
                <div className="md:hidden space-y-2 max-h-52 overflow-y-auto pr-0.5">
                  {supWorkOrders.map(m => (
                    <div key={m.id} className="p-2.5 rounded-xl border border-slate-200 bg-white text-xs space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <b className="text-slate-900 block leading-snug break-words">{m.title}</b>
                          <span className="font-mono text-[10.5px] text-blue-800 block break-words">{m.no} · {m.date} · {m.mechanic}</span>
                        </div>
                        <Badge variant={m.status === 'Completed' ? 'green' : 'amber'}>
                          {m.status === 'Completed' ? t('Imekamilika', 'Completed') : t('Inaendelea', 'In Progress')}
                        </Badge>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                        <span>{m.arrangement}</span>
                        <b className="font-mono text-slate-900 tabular-nums">{tzs(m.totalCost)}</b>
                      </div>
                    </div>
                  ))}
                  {supWorkOrders.length === 0 && (
                    <div className="p-3 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      {t('Hakuna matengenezo ya boti kwa mvuvi huyu.', 'No boat maintenance work orders for this fisherman.')}
                    </div>
                  )}
                </div>
                <div className="hidden md:block">
                  <DataTable
                    data={supWorkOrders}
                    showFilters={false}
                    compact
                    pageSize={5}
                    emptyText={t('Hakuna matengenezo ya boti kwa mvuvi huyu.', 'No boat maintenance work orders for this fisherman.')}
                    columns={[
                      {
                        id: 'no',
                        header: t('Oda #', 'Order #'),
                        accessorKey: 'no',
                        cell: ({ row }) => <TableCode>{row.original.no}</TableCode>,
                      },
                      { id: 'date', header: t('Tarehe', 'Date'), accessorKey: 'date' },
                      { id: 'title', header: t('Kazi', 'Job Title'), accessorKey: 'title' },
                      { id: 'mechanic', header: t('Fundi', 'Mechanic'), accessorKey: 'mechanic' },
                      {
                        id: 'totalCost',
                        header: t('Jumla ya Gharama', 'Total Cost'),
                        accessorKey: 'totalCost',
                        cell: ({ row }) => <span className="font-mono">{tzs(row.original.totalCost)}</span>,
                      },
                      { id: 'arrangement', header: t('Utaratibu', 'Arrangement'), accessorKey: 'arrangement' },
                      {
                        id: 'status',
                        header: t('Hali', 'Status'),
                        accessorKey: 'status',
                        cell: ({ row }) => (
                          <Badge variant={row.original.status === 'Completed' ? 'green' : 'amber'}>
                            {row.original.status === 'Completed' ? t('Imekamilika', 'Completed') : t('Inaendelea', 'In Progress')}
                          </Badge>
                        ),
                      },
                    ]}
                  />
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center justify-between gap-2">
                  <span>{t('4. Makato ya Samaki & Malipo', '4. Catch Deductions & Settlements')} ({supSettlements.length})</span>
                  <span className="text-slate-500 font-normal text-[11px]">{t('Uhakiki wa hesabu', 'Cross-reconciliation')}</span>
                </h4>
                <div className="md:hidden space-y-2 max-h-52 overflow-y-auto pr-0.5">
                  {supSettlements.map(st => (
                    <div key={st.id} className="p-2.5 rounded-xl border border-slate-200 bg-white text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <b className="font-mono text-blue-800 break-words">{st.no} · {st.date}</b>
                        <b className="font-mono text-emerald-700 shrink-0 tabular-nums">{tzs(st.paidNow ?? st.netPayable)}</b>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 bg-slate-50 rounded-lg p-1.5 text-[11px]">
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-400 block">{t('Samaki', 'Fish')}</span>
                          <b className="font-mono text-slate-900 block break-words tabular-nums">{tzs(st.fishTotal)}</b>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-400 block">{t('Makato', 'Deducted')}</span>
                          <b className="font-mono text-red-600 block break-words tabular-nums">-{tzs((st.fuelDeducted || 0) + (st.maintDeducted || 0))}</b>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-400 block">{t('Salio', 'Balance')}</span>
                          <b className={`font-mono block break-words tabular-nums ${(+st.purBalance || 0) > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{tzs(st.purBalance ?? 0)}</b>
                        </div>
                      </div>
                    </div>
                  ))}
                  {supSettlements.length === 0 && (
                    <div className="p-3 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      {t('Hakuna makato yaliyorekodiwa bado.', 'No catch deductions settled yet.')}
                    </div>
                  )}
                </div>
                <div className="hidden md:block">
                  <DataTable
                    data={supSettlements}
                    showFilters={false}
                    compact
                    pageSize={5}
                    emptyText={t('Hakuna makato yaliyorekodiwa bado.', 'No catch deductions settled yet.')}
                    columns={[
                      {
                        id: 'no',
                        header: t('Makato #', 'Settlement #'),
                        accessorKey: 'no',
                        cell: ({ row }) => <TableCode>{row.original.no}</TableCode>,
                      },
                      { id: 'date', header: t('Tarehe', 'Date'), accessorKey: 'date' },
                      {
                        id: 'fishTotal',
                        header: t('Thamani ya Samaki', 'Fish Value'),
                        accessorKey: 'fishTotal',
                        cell: ({ row }) => <span className="font-mono">{tzs(row.original.fishTotal)}</span>,
                      },
                      {
                        id: 'fuelDeducted',
                        header: t('Mafuta Yaliyokatwa', 'Fuel Deducted'),
                        accessorFn: st => st.fuelDeducted || 0,
                        cell: ({ row }) => <span className="font-mono text-red-600">-{tzs(row.original.fuelDeducted || 0)}</span>,
                      },
                      {
                        id: 'maintDeducted',
                        header: t('Matengenezo Yaliyokatwa', 'Maintenance Deducted'),
                        accessorFn: st => st.maintDeducted || 0,
                        cell: ({ row }) => <span className="font-mono text-amber-700">-{tzs(row.original.maintDeducted || 0)}</span>,
                      },
                      {
                        id: 'netPayable',
                        header: t('Malipo Halisi', 'Net Payable'),
                        accessorKey: 'netPayable',
                        cell: ({ row }) => <span className="font-mono font-bold text-slate-900">{tzs(row.original.netPayable)}</span>,
                      },
                      {
                        id: 'paidNow',
                        header: t('Alipwa Sasa', 'Paid Now'),
                        accessorFn: st => st.paidNow ?? st.netPayable,
                        cell: ({ row }) => <span className="font-mono font-bold text-emerald-700">{tzs(row.original.paidNow ?? row.original.netPayable)}</span>,
                      },
                      {
                        id: 'purBalance',
                        header: t('Salio', 'Balance'),
                        accessorFn: st => st.purBalance ?? 0,
                        cell: ({ row }) => (
                          <span className={`font-mono ${(+row.original.purBalance || 0) > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {tzs(row.original.purBalance ?? 0)}
                          </span>
                        ),
                      },
                    ]}
                  />
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center justify-between gap-2">
                  <span>{t('5. Malipo Aliyopokea', '5. Payments Received')} ({supPayments.length})</span>
                  <span className="text-emerald-700 font-bold text-[11px]">{t('Jumla:', 'Total:')} {tzs(totalPaidCash)}</span>
                </h4>
                <div className="md:hidden space-y-2 max-h-52 overflow-y-auto pr-0.5">
                  {supPayments.map(p => (
                    <div key={p.id} className="p-2.5 rounded-xl border border-slate-200 bg-white text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <b className="font-mono text-blue-800 block break-words">{p.ref || p.no || p.id}</b>
                        <span className="text-[11px] text-slate-500 block leading-snug break-words">{p.date} · {p.m} {p.pur ? `· ${p.pur}` : ''}</span>
                      </div>
                      <b className="font-mono font-bold text-emerald-700 shrink-0 tabular-nums">{tzs(p.amt)}</b>
                    </div>
                  ))}
                  {supPayments.length === 0 && (
                    <div className="p-3 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      {t('Hakuna malipo yaliyorekodiwa bado.', 'No payments recorded yet.')}
                    </div>
                  )}
                </div>
                <div className="hidden md:block">
                  <DataTable
                    data={supPayments}
                    showFilters={false}
                    compact
                    pageSize={5}
                    emptyText={t('Hakuna malipo yaliyorekodiwa bado.', 'No payments recorded yet.')}
                    columns={[
                      {
                        id: 'ref',
                        header: t('Risiti #', 'Receipt #'),
                        accessorFn: p => p.ref || p.no || p.id,
                        cell: ({ row }) => <TableCode>{row.original.ref || row.original.no || row.original.id}</TableCode>,
                      },
                      {
                        id: 'date',
                        header: t('Tarehe', 'Date'),
                        accessorKey: 'date',
                        cell: ({ row }) => <span className="font-mono">{row.original.date}</span>,
                      },
                      {
                        id: 'pur',
                        header: t('Manunuzi', 'Purchase'),
                        accessorFn: p => p.pur || '-',
                        cell: ({ row }) => <span className="font-mono text-xs text-blue-700">{row.original.pur || '-'}</span>,
                      },
                      { id: 'm', header: t('Njia ya Malipo', 'Channel'), accessorKey: 'm' },
                      {
                        id: 'amt',
                        header: t('Kiasi Alicholipwa', 'Amount Paid'),
                        accessorKey: 'amt',
                        cell: ({ row }) => <span className="font-mono font-bold text-emerald-700">{tzs(row.original.amt)}</span>,
                      },
                    ]}
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-slate-200">
                <div className="grid grid-cols-2 sm:flex items-center gap-2">
                  {supBal(s, viewSup.id) > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewSup
                        setViewSup(null)
                        setPaySup(target)
                        setPayForm({ amt: String(supBal(s, target.id)), m: 'M-Pesa (Mobile Money)' })
                      }}
                      className="btn-primary justify-center text-xs bg-emerald-600 hover:bg-emerald-700 min-h-[40px]"
                    >
                      <CreditCard size={13} /> {t('Lipa Salio Sasa', 'Pay Balance Now')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className={`btn-secondary justify-center text-xs min-h-[40px] ${supBal(s, viewSup.id) <= 0 ? 'col-span-2 sm:col-span-1' : ''}`}
                  >
                    <FileText size={13} /> {t('Chapa Taarifa', 'Print Statement')}
                  </button>
                </div>
                <button type="button" onClick={() => setViewSup(null)} className="btn-secondary justify-center text-xs min-h-[40px] w-full sm:w-auto">
                  {t('Funga', 'Close')}
                </button>
              </div>
            </div>
          </Modal>
        )
      })()}

      {/* Fast Payment Modal */}
      {paySup && (
        <Modal
          title={`${t('Lipa Mvuvi:', 'Pay Supplier:')} ${paySup.name}`}
          subtitle={`${t('Deni Linalodaiwa:', 'Outstanding Balance:')} ${tzs(supBal(s, paySup.id))}`}
          onClose={() => setPaySup(null)}
        >
          <div className="flex flex-col gap-4">
            <Field label={t('Kiasi cha Malipo (TZS)', 'Disbursement Amount (TZS)')}>
              <input
                type="number"
                value={payForm.amt}
                onChange={e => setPayForm({ ...payForm, amt: e.target.value })}
                max={supBal(s, paySup.id)}
                className="input-field font-mono font-bold text-lg"
              />
              {+payForm.amt > supBal(s, paySup.id) && (
                <span className="text-[11px] text-rose-600 font-semibold">
                  {t('Kiasi kinazidi salio la mvuvi.', 'Amount exceeds the supplier balance.')}
                </span>
              )}
            </Field>

            <Field label={t('Njia ya Malipo', 'Payment Channel')}>
              <select
                value={payForm.m}
                onChange={e => setPayForm({ ...payForm, m: e.target.value })}
                className="input-field"
              >
                <option>M-Pesa (Mobile Money)</option>
                <option>Airtel Money</option>
                <option>Tigo Pesa</option>
                <option>CRDB / NMB Bank Transfer</option>
                <option>Cash Voucher</option>
              </select>
            </Field>

            <button
              type="button"
              onClick={handlePay}
              disabled={!(+payForm.amt > 0)}
              className="btn-primary bg-emerald-600 hover:bg-emerald-700"
            >
              {t('Thibitisha & Toa Risiti ya Malipo', 'Confirm & Issue Disbursement Receipt')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
