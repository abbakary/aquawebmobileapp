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

      {/* ─── SEARCH + FILTER CHIPS (Screen 4 Mobile + Desktop) ─── */}
      <div className="flex flex-col gap-2.5">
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
                  <b className="text-[14px] font-bold text-slate-900 block truncate">{sup.name}</b>
                  <span className="text-[11.5px] text-slate-500 block truncate">
                    {code} · {shortSourceLabel(sup)}
                  </span>
                  <span className="text-[11.5px] text-slate-500 block truncate">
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
      <div className="hidden md:block data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{t('Namba & Jina la Mvuvi', 'Supplier Code & Name')}</th>
              <th>{t('Kundi & Boti', 'Category & Boat')}</th>
              <th>{t('Mwalo & Simu', 'Landing Site & Phone')}</th>
              <th>{t('Jumla Aliyouza', 'Total Supplied')}</th>
              <th>{t('Maelezo ya Akaunti', 'Account Details')}</th>
              <th>{t('Salio Halisi', 'Net Balance')}</th>
              <th className="text-right">{t('Vitendo', 'Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {filteredSuppliers.map(sup => {
              const supBatches = s.batches.filter(b => b.sup === sup.id)
              const supKg = supBatches.reduce((sum, b) => sum + b.kg, 0)
              const stmt = supAccountStatement(s, sup.id)
              const bal = supBal(s, sup.id)
              const linkedBoat = (s.boats || []).find(bt => bt.ownerId === sup.id || bt.supId === sup.id)
              const purchaseRows = supPurchaseStatus(s, sup.id)
              const nUnpaid = purchaseRows.filter(r => r.status === 'unpaid').length
              const nPartial = purchaseRows.filter(r => r.status === 'partial').length
              return (
                <tr key={sup.id}>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-800 font-bold flex items-center justify-center text-xs border border-blue-200 shrink-0">
                        {sup.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <b className="text-slate-900 block">{sup.name}</b>
                        <small className="text-slate-400 font-mono">{sup.no || 'SUP-00' + sup.id.slice(1)}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex flex-col gap-1 items-start">
                      <Badge variant={sup.cat === 'BMU Fishing Group' ? 'blue' : 'neutral'}>
                        {catLabel ? catLabel(sup.cat) : sup.cat}
                      </Badge>
                      <small className="text-[11px] text-slate-500 font-mono">
                        {linkedBoat ? `${linkedBoat.name} (${linkedBoat.regNo || linkedBoat.reg})` : (sup.boat || '—')}
                      </small>
                    </div>
                  </td>
                  <td>
                    <div className="flex flex-col">
                      <span className="text-slate-800 flex items-center gap-1 text-xs font-medium">
                        <MapPin size={12} className="text-slate-400" /> {sup.site}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 mt-0.5">{sup.phone}</span>
                    </div>
                  </td>
                  <td>
                    <b className="font-mono text-slate-900 block">{f(supKg)} kg</b>
                    <small className="text-[11px] text-slate-400">{supBatches.length} {t('mizigo', 'batches')}</small>
                  </td>
                  <td>
                    <div className="flex flex-col text-[11px] font-mono">
                      <span className="text-slate-700">{t('Samaki:', 'Fish:')} <b>{tzs(stmt.totalCatchValue)}</b></span>
                      <span className="text-emerald-700">{t('Amelipwa:', 'Paid:')} {tzs(stmt.totalCatchPaid)}</span>
                      {(stmt.fuelDebt > 0 || stmt.maintDebt > 0) ? (
                        <span className="text-rose-600">
                          {t('Deni Mafuta/Boti:', 'Fuel/Maint Debt:')} -{tzs(stmt.fuelDebt + stmt.maintDebt)}
                        </span>
                      ) : (
                        <span className="text-emerald-600">{t('Hana deni la mafuta/boti', 'No fuel/boat debt')}</span>
                      )}
                      <span className="text-slate-500">
                        {purchaseRows.length} {t('manunuzi', 'purchases')}
                        {nUnpaid > 0 && ` · ${nUnpaid} ${t('hayajalipwa', 'unpaid')}`}
                        {nPartial > 0 && ` · ${nPartial} ${t('kiasi', 'partial')}`}
                      </span>
                    </div>
                  </td>
                  <td>
                    <b className={`font-mono ${stmt.netBalance > 0 ? 'text-rose-600 font-bold' : 'text-emerald-700'}`}>
                      {tzs(stmt.netBalance)}
                    </b>
                    <small className="block text-[10px] text-slate-400">
                      {stmt.netBalance > 0 ? t('Anadai malipo', 'Payable') : t('Akaunti safi', 'Settled')}
                    </small>
                  </td>
                  <td className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <ViewBtn onClick={() => setViewSup(sup)} />
                      {bal > 0 && (
                        <button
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
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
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
                  <span className="text-[10px] uppercase font-bold text-slate-400 block truncate">{t('Samaki Aliyouza', 'Gross Catch')}</span>
                  <b className="font-mono text-slate-900 text-sm block truncate tabular-nums">{tzs(statement.totalCatchValue)}</b>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-amber-800 block truncate">{t('Makato ya Deni', 'Deductions')}</span>
                  <b className="font-mono text-amber-700 text-sm block truncate tabular-nums">-{tzs(statement.totalCatchDeductions)}</b>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-blue-900 block truncate">{t('Thamani Halisi', 'Net Payable')}</span>
                  <b className="font-mono text-blue-900 text-sm block truncate tabular-nums">{tzs(statement.totalCatchNet)}</b>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 block truncate">{t('Amelipwa Taslimu', 'Cash Paid')}</span>
                  <b className="font-mono text-emerald-700 text-sm block truncate tabular-nums">{tzs(totalPaidCash)}</b>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-red-700 block truncate">{t('Madeni ya Mafuta/Boti', 'Fuel/Maint Debt')}</span>
                  <b className="font-mono text-red-600 text-sm block truncate tabular-nums">-{tzs(statement.totalDebt)}</b>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-slate-700 block truncate">{t('Salio Halisi', 'Net Balance')}</span>
                  <b className={`font-mono text-sm font-extrabold block truncate tabular-nums ${statement.netBalance >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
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
                            <b className="text-slate-900 block truncate">{spLabel(b.sp)} · {f(b.kg)} kg</b>
                            <span className="font-mono text-[10.5px] text-blue-700 block truncate">{b.pur} · {b.no} · {b.date}</span>
                          </div>
                          <Badge variant={r.status === 'paid' ? 'green' : r.status === 'partial' ? 'amber' : 'red'}>
                            {r.status === 'paid' ? t('Imelipwa', 'Paid') : r.status === 'partial' ? t('Kiasi', 'Partial') : t('Haijalipwa', 'Unpaid')}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 bg-slate-50 rounded-lg p-1.5 text-[11px]">
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-400 block">{t('Halisi', 'Net')}</span>
                            <b className="font-mono text-slate-900 block truncate tabular-nums">{tzs(r.net)}</b>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-400 block">{t('Imelipwa', 'Paid')}</span>
                            <b className="font-mono text-emerald-700 block truncate tabular-nums">{tzs(r.paid)}</b>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-400 block">{t('Salio', 'Balance')}</span>
                            <b className={`font-mono block truncate tabular-nums ${r.balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{tzs(r.balance)}</b>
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
                <div className="hidden md:block data-table-wrap max-h-44">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('Tarehe', 'Date')}</th>
                        <th>{t('Manunuzi / Mzigo', 'Purchase / Batch')}</th>
                        <th>{t('Aina', 'Species')}</th>
                        <th>{t('Uzito', 'Weight')}</th>
                        <th>{t('Jumla', 'Gross')}</th>
                        <th>{t('Makato', 'Deductions')}</th>
                        <th>{t('Halisi', 'Net')}</th>
                        <th>{t('Imelipwa', 'Paid')}</th>
                        <th>{t('Salio', 'Balance')}</th>
                        <th>{t('Hali', 'Status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {purchaseRows.map(r => {
                        const b = r.batch
                        return (
                          <tr key={b.id}>
                            <td className="font-mono text-xs">{b.date}</td>
                            <td>
                              <span className="font-mono text-xs text-blue-700 block">{b.pur}</span>
                              <small className="font-mono text-slate-400">{b.no}</small>
                            </td>
                            <td>{spLabel(b.sp)}</td>
                            <td className="font-mono">{f(b.kg)} kg</td>
                            <td className="font-mono">{tzs(tot(b))}</td>
                            <td className="font-mono text-amber-700">-{tzs(batchDeduction(s, b))}</td>
                            <td className="font-mono font-semibold">{tzs(r.net)}</td>
                            <td className="font-mono text-emerald-700">{tzs(r.paid)}</td>
                            <td className={`font-mono font-bold ${r.balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{tzs(r.balance)}</td>
                            <td>
                              <Badge variant={r.status === 'paid' ? 'green' : r.status === 'partial' ? 'amber' : 'red'}>
                                {r.status === 'paid' ? t('Imelipwa', 'Paid') : r.status === 'partial' ? t('Kiasi', 'Partial') : t('Haijalipwa', 'Unpaid')}
                              </Badge>
                            </td>
                          </tr>
                        )
                      })}
                      {purchaseRows.length === 0 && (
                        <tr><td colSpan={10} className="text-center py-3 text-slate-400">{t('Hakuna manunuzi yaliyorekodiwa bado.', 'No purchases recorded yet.')}</td></tr>
                      )}
                    </tbody>
                  </table>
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
                          <b className="font-mono text-blue-800 block truncate">{fl.no} · {fl.litres}L</b>
                          <span className="text-[11px] text-slate-500 block truncate">{fl.date} · {fl.boatReg || '-'} · {fl.arrangement}</span>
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
                <div className="hidden md:block data-table-wrap max-h-36">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('Risiti #', 'Voucher #')}</th>
                        <th>{t('Tarehe', 'Date')}</th>
                        <th>{t('Namba ya Boti', 'Boat Reg')}</th>
                        <th>{t('Lita', 'Litres')}</th>
                        <th>{t('Jumla', 'Total')}</th>
                        <th>{t('Utaratibu', 'Arrangement')}</th>
                        <th>{t('Deni Lililobaki', 'Unpaid Debt')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {supFuelIssues.map(fl => (
                        <tr key={fl.id}>
                          <td className="font-mono text-xs text-blue-800">{fl.no}</td>
                          <td>{fl.date}</td>
                          <td className="font-mono">{fl.boatReg || '-'}</td>
                          <td className="font-mono">{fl.litres}L</td>
                          <td className="font-mono">{tzs(fl.total)}</td>
                          <td>{fl.arrangement}</td>
                          <td className="font-mono text-red-600 font-bold">{tzs(fl.balance)}</td>
                        </tr>
                      ))}
                      {supFuelIssues.length === 0 && (
                        <tr><td colSpan={7} className="text-center py-3 text-slate-400">{t('Hakuna mafuta yaliyorekodiwa kwa mvuvi huyu.', 'No fuel issues logged for this fisherman.')}</td></tr>
                      )}
                    </tbody>
                  </table>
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
                          <b className="text-slate-900 block truncate">{m.title}</b>
                          <span className="font-mono text-[10.5px] text-blue-800 block truncate">{m.no} · {m.date} · {m.mechanic}</span>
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
                <div className="hidden md:block data-table-wrap max-h-36">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('Oda #', 'Order #')}</th>
                        <th>{t('Tarehe', 'Date')}</th>
                        <th>{t('Kazi', 'Job Title')}</th>
                        <th>{t('Fundi', 'Mechanic')}</th>
                        <th>{t('Jumla ya Gharama', 'Total Cost')}</th>
                        <th>{t('Utaratibu', 'Arrangement')}</th>
                        <th>{t('Hali', 'Status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {supWorkOrders.map(m => (
                        <tr key={m.id}>
                          <td className="font-mono text-xs text-blue-800">{m.no}</td>
                          <td>{m.date}</td>
                          <td className="truncate max-w-[140px]">{m.title}</td>
                          <td>{m.mechanic}</td>
                          <td className="font-mono">{tzs(m.totalCost)}</td>
                          <td>{m.arrangement}</td>
                          <td><Badge variant={m.status === 'Completed' ? 'green' : 'amber'}>{m.status === 'Completed' ? t('Imekamilika', 'Completed') : t('Inaendelea', 'In Progress')}</Badge></td>
                        </tr>
                      ))}
                      {supWorkOrders.length === 0 && (
                        <tr><td colSpan={7} className="text-center py-3 text-slate-400">{t('Hakuna matengenezo ya boti kwa mvuvi huyu.', 'No boat maintenance work orders for this fisherman.')}</td></tr>
                      )}
                    </tbody>
                  </table>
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
                        <b className="font-mono text-blue-800 truncate">{st.no} · {st.date}</b>
                        <b className="font-mono text-emerald-700 shrink-0 tabular-nums">{tzs(st.paidNow ?? st.netPayable)}</b>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 bg-slate-50 rounded-lg p-1.5 text-[11px]">
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-400 block">{t('Samaki', 'Fish')}</span>
                          <b className="font-mono text-slate-900 block truncate tabular-nums">{tzs(st.fishTotal)}</b>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-400 block">{t('Makato', 'Deducted')}</span>
                          <b className="font-mono text-red-600 block truncate tabular-nums">-{tzs((st.fuelDeducted || 0) + (st.maintDeducted || 0))}</b>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-400 block">{t('Salio', 'Balance')}</span>
                          <b className={`font-mono block truncate tabular-nums ${(+st.purBalance || 0) > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{tzs(st.purBalance ?? 0)}</b>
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
                <div className="hidden md:block data-table-wrap max-h-32">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('Makato #', 'Settlement #')}</th>
                        <th>{t('Tarehe', 'Date')}</th>
                        <th>{t('Thamani ya Samaki', 'Fish Value')}</th>
                        <th>{t('Mafuta Yaliyokatwa', 'Fuel Deducted')}</th>
                        <th>{t('Matengenezo Yaliyokatwa', 'Maintenance Deducted')}</th>
                        <th>{t('Malipo Halisi', 'Net Payable')}</th>
                        <th>{t('Alipwa Sasa', 'Paid Now')}</th>
                        <th>{t('Salio', 'Balance')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {supSettlements.map(st => (
                        <tr key={st.id}>
                          <td className="font-mono text-xs text-blue-800">{st.no}</td>
                          <td>{st.date}</td>
                          <td className="font-mono">{tzs(st.fishTotal)}</td>
                          <td className="font-mono text-red-600">-{tzs(st.fuelDeducted || 0)}</td>
                          <td className="font-mono text-amber-700">-{tzs(st.maintDeducted || 0)}</td>
                          <td className="font-mono font-bold text-slate-900">{tzs(st.netPayable)}</td>
                          <td className="font-mono font-bold text-emerald-700">{tzs(st.paidNow ?? st.netPayable)}</td>
                          <td className={`font-mono ${(+st.purBalance || 0) > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{tzs(st.purBalance ?? 0)}</td>
                        </tr>
                      ))}
                      {supSettlements.length === 0 && (
                        <tr><td colSpan={8} className="text-center py-3 text-slate-400">{t('Hakuna makato yaliyorekodiwa bado.', 'No catch deductions settled yet.')}</td></tr>
                      )}
                    </tbody>
                  </table>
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
                        <b className="font-mono text-blue-800 block truncate">{p.ref || p.no || p.id}</b>
                        <span className="text-[11px] text-slate-500 block truncate">{p.date} · {p.m} {p.pur ? `· ${p.pur}` : ''}</span>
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
                <div className="hidden md:block data-table-wrap max-h-32">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('Risiti #', 'Receipt #')}</th>
                        <th>{t('Tarehe', 'Date')}</th>
                        <th>{t('Manunuzi', 'Purchase')}</th>
                        <th>{t('Njia ya Malipo', 'Channel')}</th>
                        <th>{t('Kiasi Alicholipwa', 'Amount Paid')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {supPayments.map(p => (
                        <tr key={p.id}>
                          <td className="font-mono text-xs text-blue-800">{p.ref || p.no || p.id}</td>
                          <td className="font-mono">{p.date}</td>
                          <td className="font-mono text-xs text-blue-700">{p.pur || '-'}</td>
                          <td>{p.m}</td>
                          <td className="font-mono font-bold text-emerald-700">{tzs(p.amt)}</td>
                        </tr>
                      ))}
                      {supPayments.length === 0 && (
                        <tr><td colSpan={5} className="text-center py-3 text-slate-400">{t('Hakuna malipo yaliyorekodiwa bado.', 'No payments recorded yet.')}</td></tr>
                      )}
                    </tbody>
                  </table>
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
