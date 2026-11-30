import React, { useState, useEffect, useMemo } from 'react'
import {
  Anchor,
  Users,
  UserCheck,
  Ship,
  Phone,
  DollarSign,
  Plus,
  Search,
  Calendar,
  AlertCircle,
  Clock,
  Compass,
  FileText,
  CreditCard,
  CheckCircle2,
  ChevronRight,
  Shield,
  LifeBuoy,
  Eye,
  Wallet,
  ExternalLink
} from 'lucide-react'
import { useS, SITES, getAllLandingSites, supAccountStatement } from '../store'
import { Modal, Field, Badge, f, tzs, fmtT } from '../ui'
import FishermanAccountModal, { resolveFishermanAccount } from '../components/FishermanAccountModal'
import DataTable, { TableCode, TableStack } from '../components/DataTable'

export default function Crew({ go }) {
  const { s, a, t, T } = useS()
  const allLandingSites = useMemo(() => getAllLandingSites(s, T), [s, T])
  const [tab, setTab] = useState('company') // 'company' | 'independent' | 'financials' | 'boats'
  const [search, setSearch] = useState('')
  const [selectedBoatId, setSelectedBoatId] = useState(s.activeBoatId || (s.boats && s.boats[0]?.id) || '')

  // Modals
  const [assignOpen, setAssignOpen] = useState(false)
  const [kibaluaOpen, setKibaluaOpen] = useState(false)
  const [accountTarget, setAccountTarget] = useState(null)
  const [boatOpen, setBoatOpen] = useState(false)
  const [settleKibalua, setSettleKibalua] = useState(null)

  const openBoatInFleet = (boatId, subTab = 'accounts') => {
    if (!boatId) return
    try {
      sessionStorage.setItem('ft_open_boat', JSON.stringify({ boatId, tab: subTab }))
    } catch {}
    window.dispatchEvent(new CustomEvent('aquacatch:open-boat', { detail: { boatId, tab: subTab } }))
    go?.('fleet')
  }

  useEffect(() => {
    const applySubTab = sub => {
      if (sub && ['company', 'independent', 'financials', 'boats'].includes(sub)) {
        setTab(sub)
      }
    }
    try {
      const pending = JSON.parse(sessionStorage.getItem('ft_subtab') || 'null')
      if (pending?.tab === 'crew') {
        applySubTab(pending.subTab)
        sessionStorage.removeItem('ft_subtab')
      }
    } catch {}
    const onSubTab = e => {
      if (e.detail?.tab === 'crew') applySubTab(e.detail.subTab)
    }
    const onQuickAdd = e => {
      if (e.detail?.tab === 'crew') setAssignOpen(true)
    }
    window.addEventListener('aquacatch:subtab', onSubTab)
    window.addEventListener('aquacatch:quick-add', onQuickAdd)
    return () => {
      window.removeEventListener('aquacatch:subtab', onSubTab)
      window.removeEventListener('aquacatch:quick-add', onQuickAdd)
    }
  }, [])

  // Form states
  const [assignForm, setAssignForm] = useState({
    boatId: selectedBoatId,
    fisherMode: 'new',
    supId: '',
    fishermanName: '',
    position: 'Crew',
    accountType: 'Permanent',
    phone: '',
    nida: '',
    startDate: new Date().toISOString().slice(0, 10),
  })

  const [kibaluaForm, setKibaluaForm] = useState({
    boatId: selectedBoatId,
    fishermanName: '',
    phone: '',
    durationDays: 3,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    dailyRate: 15000,
    advancePaid: 0,
    notes: '',
  })

  const [boatForm, setBoatForm] = useState({
    name: '',
    code: '',
    regNo: '',
    captainMode: 'new',
    captainSupId: '',
    captain: '',
    captainPhone: '',
    engine: 'Yamaha 40HP Enduro 2-Stroke',
    siteMode: 'existing',
    landingSite: SITES[0] || 'Mwanza (Kirumba Mwaloni)',
    newLandingSite: '',
    boatType: 'FRP Insulated Catch Vessel (10m)',
    ownerType: 'Company-managed',
  })

  const [kibaluaSettleForm, setKibaluaSettleForm] = useState({
    finalPayment: '',
    method: 'Cash',
    notes: 'Kibalua completed payout',
  })

  const boats = s.boats || []
  const crewAssignments = s.boatCrewAssignments || []
  const kibaluaList = s.kibaluaEngagements || []
  const suppliers = s.suppliers || []

  // Active boat
  const activeBoat = boats.find(b => b.id === selectedBoatId) || boats[0]

  // Counts
  const totalPermanentCrew = crewAssignments.filter(c => c.status === 'Active').length
  const totalKibaluaActive = kibaluaList.filter(k => k.status === 'Active').length
  const totalIndependent = suppliers.filter(sup => 
    sup.source_type === 'independent' || sup.cat?.toLowerCase().includes('individual') || (!sup.source_type && !sup.cat?.toLowerCase().includes('bmu'))
  ).length

  // Filtered lists
  const filteredAssignments = crewAssignments.filter(c => {
    const matchesSearch = c.fishermanName.toLowerCase().includes(search.toLowerCase()) ||
      c.boatName?.toLowerCase().includes(search.toLowerCase()) ||
      c.phone?.includes(search)
    const matchesBoat = !selectedBoatId || c.boatId === selectedBoatId
    return matchesSearch && matchesBoat
  })

  const filteredKibalua = kibaluaList.filter(k => {
    const matchesSearch = k.fishermanName.toLowerCase().includes(search.toLowerCase()) ||
      k.boatName?.toLowerCase().includes(search.toLowerCase()) ||
      k.phone?.includes(search)
    const matchesBoat = !selectedBoatId || k.boatId === selectedBoatId
    return matchesSearch && matchesBoat
  })

  const handleCreateAssignment = () => {
    const existingSup = assignForm.fisherMode === 'existing'
      ? suppliers.find(sup => sup.id === assignForm.supId)
      : null
    const resolvedName = existingSup ? existingSup.name : assignForm.fishermanName.trim()
    const resolvedPhone = existingSup ? (existingSup.phone || assignForm.phone) : assignForm.phone
    const resolvedNida = existingSup ? (existingSup.nida || assignForm.nida) : assignForm.nida
    if (!resolvedName || !assignForm.boatId) return
    const targetBoat = boats.find(b => b.id === assignForm.boatId)
    a.assignBoatCrew({
      boatId: assignForm.boatId,
      supId: existingSup?.id || assignForm.supId || '',
      fishermanName: resolvedName,
      position: assignForm.position,
      accountType: assignForm.accountType,
      phone: resolvedPhone,
      nida: resolvedNida,
      startDate: assignForm.startDate,
      boatName: targetBoat?.name || '',
      boatReg: targetBoat?.regNo || targetBoat?.code || '',
    })
    setAssignOpen(false)
    setAssignForm({
      boatId: selectedBoatId || boats[0]?.id || '',
      fisherMode: 'new',
      supId: '',
      fishermanName: '',
      position: 'Crew',
      accountType: 'Permanent',
      phone: '',
      nida: '',
      startDate: new Date().toISOString().slice(0, 10),
    })
  }

  const handleCreateKibalua = () => {
    if (!kibaluaForm.fishermanName.trim() || !kibaluaForm.boatId) return
    const targetBoat = boats.find(b => b.id === kibaluaForm.boatId)
    a.createKibaluaEngagement({
      ...kibaluaForm,
      boatName: targetBoat?.name || '',
      boatReg: targetBoat?.regNo || targetBoat?.code || '',
    })
    setKibaluaOpen(false)
    setKibaluaForm({
      boatId: selectedBoatId,
      fishermanName: '',
      phone: '',
      durationDays: 3,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      dailyRate: 15000,
      advancePaid: 0,
      notes: '',
    })
  }

  const handleAddBoat = () => {
    if (!boatForm.name.trim()) return
    const resolvedSite = (boatForm.siteMode === 'new' ? boatForm.newLandingSite : boatForm.landingSite).trim() || allLandingSites[0] || SITES[0]
    const existingCap = boatForm.captainMode === 'existing'
      ? suppliers.find(sup => sup.id === boatForm.captainSupId)
      : null
    const captainName = existingCap ? existingCap.name : boatForm.captain.trim()
    const captainPhone = existingCap ? (existingCap.phone || '') : boatForm.captainPhone.trim()
    const cleanCode = (boatForm.code || boatForm.regNo || `MT-${String(boats.length + 12).padStart(3, '0')}`).trim()
    a.addBoat({
      name: boatForm.name.trim(),
      code: cleanCode,
      regNo: (boatForm.regNo || cleanCode).trim(),
      captain: captainName,
      captainPhone,
      captainId: existingCap?.id || '',
      ownerId: existingCap?.id || '',
      engine: boatForm.engine,
      landingSite: resolvedSite,
      boatType: boatForm.boatType,
      ownerType: boatForm.ownerType,
      crewMembers: captainName ? [`${captainName} (Captain)`] : [],
      status: 'Operational',
      operationalStatus: 'Ready for Fishing',
      fuelTankCapacityL: 150,
      estimatedFuelL: 80,
      capacityKg: 1500,
      totalKg: 0,
      totalTrips: 0,
    })
    setBoatOpen(false)
    setBoatForm({
      name: '',
      code: '',
      regNo: '',
      captainMode: 'new',
      captainSupId: suppliers[0]?.id || '',
      captain: '',
      captainPhone: '',
      engine: 'Yamaha 40HP Enduro 2-Stroke',
      siteMode: 'existing',
      landingSite: allLandingSites[0] || SITES[0],
      newLandingSite: '',
      boatType: 'FRP Insulated Catch Vessel (10m)',
      ownerType: 'Company-managed',
    })
  }

  const handleSettleKibalua = () => {
    if (!settleKibalua) return
    a.completeKibaluaEngagement(settleKibalua.id, {
      finalPaymentPaid: +kibaluaSettleForm.finalPayment || 0,
      paymentMethod: kibaluaSettleForm.method,
      notes: kibaluaSettleForm.notes,
    })
    setSettleKibalua(null)
  }

  return (
    <div className="page-body">
      {/* Central Hub Navigation Bar: Clean 4-Step Operations Flow */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-900 text-white rounded-xl shadow-sm mb-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1.5 pl-1">
            <Anchor size={14} /> {t('Kituo Kikuu:', 'Control Hub:')}
          </span>
          <div className="flex items-center gap-1 text-xs">
            <button
              type="button"
              onClick={() => go?.('suppliers')}
              className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
            >
              {t('1. Wasambazaji', '1. Suppliers')}
            </button>
            <button
              type="button"
              onClick={() => go?.('fleet')}
              className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
            >
              {t('2. Boti & Ramani', '2. Boats & Map')}
            </button>
            <span className="px-2.5 py-1 rounded-md bg-blue-600 text-white font-bold">
              {t('3. Wavuvi & Wahudumu', '3. Crew & Accounts')}
            </span>
            <button
              type="button"
              onClick={() => go?.('buy')}
              className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
            >
              {t('4. Manunuzi & Mizani', '4. Procurement')}
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={() => setBoatOpen(true)} className="btn-secondary text-xs py-1.5 bg-slate-800 text-white border-slate-700 hover:bg-slate-700">
            <Ship size={13} /> {t('Sajili Boti', 'Register Boat')}
          </button>
          <button onClick={() => setAssignOpen(true)} className="btn-primary text-xs py-1.5 bg-emerald-600 hover:bg-emerald-500">
            <Plus size={13} /> {t('Pangia Baharia', 'Assign Crew')}
          </button>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 m-0">
            {t('Usimamizi wa Wavuvi na Boti', 'Fisherman & Fleet Management')}
          </h2>
          <p className="text-xs text-slate-500 m-0 mt-0.5">
            {t(
              'Usimamizi wa mabaharia wa kampuni, manahodha, vibarua wa msimu, na wavuvi huru.',
              'Manage company-employed crew, captains, casual kibalua fishers, and independent boat fishers.'
            )}
          </p>
        </div>
        <div className="grid grid-cols-2 md:flex items-center gap-2 w-full md:w-auto">
          <button onClick={() => setBoatOpen(true)} className="btn-secondary justify-center min-h-[42px] text-xs px-3 text-center">
            <Ship size={14} className="shrink-0" /> <span className="leading-tight break-words">{t('Sajili Boti', 'Register Boat')}</span>
          </button>
          <button onClick={() => setAssignOpen(true)} className="btn-primary justify-center min-h-[42px] text-xs px-3 text-center">
            <Plus size={14} className="shrink-0" /> <span className="leading-tight break-words">{t('Pangia Baharia', 'Assign Crew')}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards (Compact 2x2 on mobile, 4-across on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3 shadow-xs min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <Ship size={18} />
          </div>
          <div className="min-w-0">
            <small className="text-[11px] font-semibold text-slate-500 block leading-tight break-words">{t('Boti za Kampuni', 'Company Fleet')}</small>
            <b className="text-base sm:text-lg font-extrabold text-slate-900 font-mono tabular-nums block leading-tight mt-0.5">
              {boats.length} <span className="text-[11px] font-sans font-semibold text-slate-400">{t('vyombo', 'vessels')}</span>
            </b>
            <span className="hidden sm:block text-[11px] text-slate-400 leading-tight break-words mt-0.5">{t('Zinazofanya kazi mialoni', 'Active fishing operations')}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3 shadow-xs min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <UserCheck size={18} />
          </div>
          <div className="min-w-0">
            <small className="text-[11px] font-semibold text-slate-500 block leading-tight break-words">{t('Wavuvi wa Kudumu', 'Permanent Crew')}</small>
            <b className="text-base sm:text-lg font-extrabold text-slate-900 font-mono tabular-nums block leading-tight mt-0.5">
              {totalPermanentCrew} <span className="text-[11px] font-sans font-semibold text-slate-400">{t('wavuvi', 'fishers')}</span>
            </b>
            <span className="hidden sm:block text-[11px] text-slate-400 leading-tight break-words mt-0.5">{t('Wamepangiwa boti', 'Assigned to boats')}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3 shadow-xs min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Clock size={18} />
          </div>
          <div className="min-w-0">
            <small className="text-[11px] font-semibold text-slate-500 block leading-tight break-words">{t('Vibarua Hai', 'Casual Fishers')}</small>
            <b className="text-base sm:text-lg font-extrabold text-slate-900 font-mono tabular-nums block leading-tight mt-0.5">
              {totalKibaluaActive} <span className="text-[11px] font-sans font-semibold text-slate-400">{t('vibarua', 'kibalua')}</span>
            </b>
            <span className="hidden sm:block text-[11px] text-slate-400 leading-tight break-words mt-0.5">{t('Mikataba ya muda mfupi', 'Short-term trips')}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3 shadow-xs min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
            <Users size={18} />
          </div>
          <div className="min-w-0">
            <small className="text-[11px] font-semibold text-slate-500 block leading-tight break-words">{t('Wavuvi Huru', 'Independent')}</small>
            <b className="text-base sm:text-lg font-extrabold text-slate-900 font-mono tabular-nums block leading-tight mt-0.5">
              {totalIndependent} <span className="text-[11px] font-sans font-semibold text-slate-400">{t('wavuvi', 'suppliers')}</span>
            </b>
            <span className="hidden sm:block text-[11px] text-slate-400 leading-tight break-words mt-0.5">{t('Wanatoa samaki kwa mauzo', 'Independent sellers')}</span>
          </div>
        </div>
      </div>

      {/* Tabs (2x2 clean grid on mobile, inline segmented bar on desktop — zero clipping) */}
      <div className="grid grid-cols-2 lg:inline-flex gap-1.5 bg-slate-100 p-1.5 rounded-2xl text-xs font-semibold w-full lg:w-fit">
        <button
          type="button"
          onClick={() => setTab('company')}
          className={`min-h-[40px] px-3 py-2 rounded-xl flex items-center justify-center lg:justify-start gap-1.5 transition ${
            tab === 'company'
              ? 'bg-white text-[#052d56] font-bold shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Anchor size={14} className="shrink-0" />
          <span className="leading-tight break-words">{t('Wavuvi wa Kampuni', 'Company Crew')}</span>
          <span className={`text-[10.5px] px-1.5 py-0.5 rounded-full font-mono tabular-nums shrink-0 ${tab === 'company' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200/80 text-slate-700'}`}>
            {crewAssignments.length + kibaluaList.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('independent')}
          className={`min-h-[40px] px-3 py-2 rounded-xl flex items-center justify-center lg:justify-start gap-1.5 transition ${
            tab === 'independent'
              ? 'bg-white text-[#052d56] font-bold shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Compass size={14} className="shrink-0" />
          <span className="leading-tight break-words">{t('Wavuvi Huru', 'Independent')}</span>
          <span className={`text-[10.5px] px-1.5 py-0.5 rounded-full font-mono tabular-nums shrink-0 ${tab === 'independent' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200/80 text-slate-700'}`}>
            {totalIndependent}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('boats')}
          className={`min-h-[40px] px-3 py-2 rounded-xl flex items-center justify-center lg:justify-start gap-1.5 transition ${
            tab === 'boats'
              ? 'bg-white text-[#052d56] font-bold shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Ship size={14} className="shrink-0" />
          <span className="leading-tight break-words">{t('Boti za Kampuni', 'Company Fleet')}</span>
          <span className={`text-[10.5px] px-1.5 py-0.5 rounded-full font-mono tabular-nums shrink-0 ${tab === 'boats' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200/80 text-slate-700'}`}>
            {boats.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('financials')}
          className={`min-h-[40px] px-3 py-2 rounded-xl flex items-center justify-center lg:justify-start gap-1.5 transition ${
            tab === 'financials'
              ? 'bg-white text-[#052d56] font-bold shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <DollarSign size={14} className="shrink-0" />
          <span className="leading-tight break-words">{t('Mizania & Mikopo', 'Accounts & Loans')}</span>
        </button>
      </div>

      {/* Tab 1: Wavuvi wa Kampuni */}
      {tab === 'company' && (
        <div className="flex flex-col gap-4">
          {/* Boat selector pill bar */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              onClick={() => setSelectedBoatId('')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors ${
                selectedBoatId === ''
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t('Boti Zote', 'All Boats')}
            </button>
            {boats.map(b => (
              <button
                key={b.id}
                onClick={() => setSelectedBoatId(b.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 flex items-center gap-1.5 transition-colors ${
                  selectedBoatId === b.id
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Ship size={13} />
                <span>{b.name}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${selectedBoatId === b.id ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'}`}>
                  {b.code || b.regNo}
                </span>
              </button>
            ))}
          </div>

          {/* Single-Boat Context Strip when viewing one boat */}
          {selectedBoatId && activeBoat && (
            <div className="bg-white border border-blue-200 rounded-2xl p-3.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#052d56] text-white flex items-center justify-center shrink-0">
                  <Ship size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                      {activeBoat.code || activeBoat.regNo}
                    </span>
                    <b className="text-sm text-slate-900 leading-snug break-words">{activeBoat.name}</b>
                  </div>
                  <span className="text-[11px] text-slate-500 block mt-0.5 leading-snug break-words">
                    {t('Nahodha:', 'Captain:')} <b className="text-slate-700">{activeBoat.captain || '—'}</b> · {activeBoat.landingSite || '—'} ·{' '}
                    {filteredAssignments.filter(c => c.status === 'Active').length} {t('wahudumu hai', 'active crew')} · {filteredKibalua.filter(k => k.status === 'Active').length} {t('vibarua', 'kibalua')}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 md:flex items-center gap-2 w-full md:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => openBoatInFleet(activeBoat.id, 'accounts')}
                  className="btn-secondary justify-center min-h-[40px] text-xs py-1.5 px-3 border-blue-200 text-blue-800 hover:bg-blue-50 text-center"
                >
                  <Wallet size={13} className="shrink-0" /> <span className="leading-tight break-words">{t('Akaunti za Boti', 'Boat Accounts')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openBoatInFleet(activeBoat.id, 'overview')}
                  className="btn-primary justify-center min-h-[40px] text-xs py-1.5 px-3 text-center"
                >
                  <ExternalLink size={13} className="shrink-0" /> <span className="leading-tight break-words">{t('Wasifu wa Boti', 'Boat Profile')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Mobile Search bar (< md) */}
          <div className="flex md:hidden flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder={t('Tafuta baharia au nahodha kwa jina, boti, simu...', 'Search crew member by name, boat, phone...')}
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="input-field !pl-10 text-xs"
              />
            </div>
          </div>

          {/* Table: Permanent Crew */}
          <div className="card p-0 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 m-0">
                  {t('Wavuvi na Mabaharia wa Kudumu (Permanent Crew)', 'Permanent Boat Crew & Captains')}
                </h3>
                <span className="text-[11px] text-slate-400">
                  {t('Bonyeza mvuvi yeyote kufungua akaunti yake kamili', 'Click any fisherman to open their full individual account')}
                </span>
              </div>
              <span className="text-xs text-slate-400 font-mono shrink-0">{filteredAssignments.length} {t('walioorodheshwa', 'listed')}</span>
            </div>
            {/* Mobile Permanent Crew Cards (< md) */}
            <div className="md:hidden p-3 flex flex-col gap-2.5 bg-slate-50/50">
              {filteredAssignments.length === 0 ? (
                <div className="text-center py-6 text-slate-400 text-xs">
                  {t('Hakuna baharia aliyepangiwa boti hii bado.', 'No permanent crew assigned to this vessel yet.')}
                </div>
              ) : (
                filteredAssignments.map(asg => {
                  const acct = resolveFishermanAccount(s, {
                    assignment: asg,
                    boatId: asg.boatId,
                    supId: asg.supId,
                    name: asg.fishermanName,
                    phone: asg.phone,
                    nida: asg.nida,
                  })
                  const openAcct = () =>
                    setAccountTarget({
                      assignment: asg,
                      boatId: asg.boatId,
                      supId: asg.supId,
                      name: asg.fishermanName,
                      phone: asg.phone,
                      nida: asg.nida,
                    })
                  return (
                    <div
                      key={asg.id}
                      onClick={openAcct}
                      className="mobile-card flex flex-col gap-2 cursor-pointer hover:border-blue-300 transition"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-800 font-bold flex items-center justify-center text-xs border border-blue-200 shrink-0">
                            {asg.fishermanName.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <b className="text-sm text-slate-900 block leading-snug break-words">{asg.fishermanName}</b>
                            <span className="text-[11px] font-medium text-blue-600 block leading-snug break-words">
                              {asg.position === 'Captain' ? t('Nahodha (Captain)', 'Captain') : `${asg.position || t('Baharia', 'Crew')} · ${asg.rateAgreement || ''}`}
                            </span>
                            <span className="text-[11px] text-slate-500 block leading-snug break-words">
                              {asg.boatName} · {asg.phone || '-'}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <Badge variant={asg.status === 'Active' ? 'green' : 'neutral'}>{asg.status}</Badge>
                          <b className={`font-mono text-xs block mt-1 whitespace-nowrap tabular-nums ${acct.netPersonalBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {tzs(acct.netPersonalBalance)}
                          </b>
                        </div>
                      </div>
                      <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400 font-mono">{asg.nida ? `NIDA: ${asg.nida}` : asg.startDate}</span>
                        <span className="font-bold text-blue-700 inline-flex items-center gap-1">
                          {t('Fungua Akaunti Kamili', 'Open Full Account')} <ChevronRight size={13} />
                        </span>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="hidden md:block p-3 bg-slate-50/30">
              <DataTable
                data={filteredAssignments}
                filterTitle={t('Vichujio vya Mabaharia', 'Filters')}
                filterSubtitle={t('Tafuta na uchuje mabaharia wa kudumu na manahodha', 'Search and filter permanent crew members and captains')}
                searchPlaceholder={t('Tafuta baharia, cheo, boti au simu...', 'Search fisherman, position, vessel or phone...')}
                searchAccessor={asg => `${asg.fishermanName} ${asg.position || ''} ${asg.boatName || ''} ${asg.boatReg || ''} ${asg.phone || ''} ${asg.nida || ''}`}
                filters={[
                  {
                    key: 'position',
                    label: t('Vyeo Vyote', 'All Positions'),
                    options: Array.from(new Set(crewAssignments.map(c => c.position).filter(Boolean))).map(p => ({ value: p, label: p })),
                  },
                  {
                    key: 'status',
                    label: t('Hali Zote', 'All Status'),
                    options: [
                      { value: 'Active', label: t('Hai', 'Active') },
                      { value: 'Inactive', label: t('Ameondoka', 'Inactive') },
                    ],
                  },
                ]}
                emptyText={t('Hakuna baharia aliyepangiwa boti hii bado.', 'No permanent crew assigned to this vessel yet.')}
                onRowClick={asg =>
                  setAccountTarget({
                    assignment: asg,
                    boatId: asg.boatId,
                    supId: asg.supId,
                    name: asg.fishermanName,
                    phone: asg.phone,
                    nida: asg.nida,
                  })
                }
                columns={[
                  {
                    id: 'name',
                    header: t('Jina la Mvuvi & Cheo', 'Fisherman & Position'),
                    accessorKey: 'fishermanName',
                    cell: ({ row }) => {
                      const asg = row.original
                      return (
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-800 font-bold flex items-center justify-center text-xs border border-blue-200 shrink-0">
                            {asg.fishermanName.slice(0, 2).toUpperCase()}
                          </div>
                          <TableStack
                            title={asg.fishermanName}
                            sub={asg.position === 'Captain' ? t('Nahodha (Captain)', 'Captain') : `${asg.position || 'Baharia'}${asg.rateAgreement ? ` · ${asg.rateAgreement}` : ''}`}
                          />
                        </div>
                      )
                    },
                  },
                  {
                    id: 'boat',
                    header: t('Boti Aliyopangiwa', 'Assigned Vessel'),
                    accessorKey: 'boatName',
                    cell: ({ row }) => (
                      <TableStack
                        title={row.original.boatName}
                        sub={row.original.boatReg}
                      />
                    ),
                  },
                  {
                    id: 'contact',
                    header: t('Mawasiliano & NIDA', 'Phone & NIDA'),
                    accessorFn: asg => asg.phone || '-',
                    cell: ({ row }) => (
                      <TableStack
                        mono
                        title={row.original.phone || '-'}
                        sub={row.original.nida ? `NIDA: ${row.original.nida}` : null}
                      />
                    ),
                  },
                  {
                    id: 'startDate',
                    header: t('Tarehe ya Kuanza', 'Start Date'),
                    accessorKey: 'startDate',
                    cell: ({ row }) => <span className="text-xs text-slate-600 font-mono whitespace-nowrap">{row.original.startDate}</span>,
                  },
                  {
                    id: 'status',
                    header: t('Hali', 'Status'),
                    accessorKey: 'status',
                    cell: ({ row }) => (
                      <Badge variant={row.original.status === 'Active' ? 'green' : 'neutral'}>
                        {row.original.status}
                      </Badge>
                    ),
                  },
                  {
                    id: 'balance',
                    header: t('Salio la Akaunti', 'Account Balance'),
                    meta: { align: 'right', nowrap: true },
                    accessorFn: asg =>
                      resolveFishermanAccount(s, {
                        assignment: asg,
                        boatId: asg.boatId,
                        supId: asg.supId,
                        name: asg.fishermanName,
                        phone: asg.phone,
                        nida: asg.nida,
                      }).netPersonalBalance,
                    cell: ({ row }) => {
                      const asg = row.original
                      const acct = resolveFishermanAccount(s, {
                        assignment: asg,
                        boatId: asg.boatId,
                        supId: asg.supId,
                        name: asg.fishermanName,
                        phone: asg.phone,
                        nida: asg.nida,
                      })
                      return (
                        <b className={`font-mono text-xs tabular-nums ${acct.netPersonalBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {tzs(acct.netPersonalBalance)}
                        </b>
                      )
                    },
                  },
                  {
                    id: 'actions',
                    header: t('Akaunti', 'Account'),
                    meta: { align: 'right', nowrap: true },
                    cell: ({ row }) => {
                      const asg = row.original
                      return (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation()
                            setAccountTarget({
                              assignment: asg,
                              boatId: asg.boatId,
                              supId: asg.supId,
                              name: asg.fishermanName,
                              phone: asg.phone,
                              nida: asg.nida,
                            })
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                        >
                          {t('Akaunti', 'Account')} <ChevronRight size={12} />
                        </button>
                      )
                    },
                  },
                ]}
              />
            </div>
          </div>

          {/* Table: Casual Kibalua Fishers */}
          <div className="card p-0 overflow-hidden mt-2">
            <div className="px-4 py-3 bg-amber-50/70 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 m-0 flex items-center gap-1.5">
                  <Clock size={14} className="text-amber-600 shrink-0" />
                  {t('Wavuvi wa Muda / Vibarua', 'Casual Fishers (Kibalua)')}
                </h3>
                <span className="text-[11px] text-amber-700 font-mono">{filteredKibalua.length} {t('rekodi', 'records')}</span>
              </div>
              <button
                type="button"
                onClick={() => setKibaluaOpen(true)}
                className="md:hidden min-h-[36px] px-3 py-1 rounded-xl bg-amber-500 text-[#042242] text-xs font-bold inline-flex items-center gap-1 shadow-xs whitespace-nowrap"
              >
                <Plus size={13} /> {t('Kibalua Mpya', 'New Kibalua')}
              </button>
            </div>
            {/* Mobile Kibalua Cards (< md) */}
            <div className="md:hidden p-3 flex flex-col gap-2.5 bg-slate-50/50">
              {filteredKibalua.length === 0 ? (
                <div className="text-center py-6 text-slate-400 text-xs">
                  {t('Hakuna kibarua hai kwa sasa.', 'No casual kibalua engagements active.')}
                </div>
              ) : (
                filteredKibalua.map(k => {
                  const netRem = k.remainingPayable ?? (k.dailyRate * k.durationDays - (k.advancePaid || 0))
                  return (
                    <div
                      key={k.id}
                      onClick={() => setAccountTarget({ kibalua: k, boatId: k.boatId, name: k.fishermanName, phone: k.phone })}
                      className="mobile-card flex flex-col gap-2 cursor-pointer hover:border-amber-300 transition"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <b className="text-sm text-slate-900 block leading-snug break-words">{k.fishermanName}</b>
                          <span className="text-[11px] font-mono text-slate-500 block">
                            {k.no || 'KIB-' + k.id.slice(0, 6)} · {k.boatName}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {k.durationDays} {t('siku', 'days')} · {tzs(k.dailyRate)}/{t('siku', 'day')}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <b className="font-mono text-sm text-blue-700 block whitespace-nowrap tabular-nums">{tzs(netRem)}</b>
                          <Badge variant={k.status === 'Active' ? 'amber' : 'neutral'}>{k.status}</Badge>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation()
                            setAccountTarget({ kibalua: k, boatId: k.boatId, name: k.fishermanName, phone: k.phone })
                          }}
                          className="btn-secondary text-xs flex-1"
                        >
                          <Eye size={13} /> {t('Akaunti', 'Account')}
                        </button>
                        {k.status === 'Active' && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation()
                              setSettleKibalua(k)
                              setKibaluaSettleForm({
                                finalPayment: String(netRem),
                                method: 'Cash',
                                notes: 'Kibalua completion settlement'
                              })
                            }}
                            className="btn-primary text-xs bg-[#18b8b2] hover:bg-[#139c97] flex-1"
                          >
                            <CheckCircle2 size={14} /> {t('Kamilisha', 'Settle')}
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="hidden md:block p-3 bg-slate-50/30">
              <DataTable
                data={filteredKibalua}
                filterTitle={t('Vichujio vya Vibarua', 'Filters')}
                filterSubtitle={t('Tafuta na uchuje vibarua wa muda na malipo yao', 'Search and filter casual kibalua engagements')}
                searchPlaceholder={t('Tafuta jina la kibarua, namba au boti...', 'Search kibalua name, code or boat...')}
                searchAccessor={k => `${k.no || ''} ${k.fishermanName} ${k.boatName || ''} ${k.phone || ''}`}
                filters={[
                  {
                    key: 'status',
                    label: t('Hali Zote', 'All Status'),
                    options: [
                      { value: 'Active', label: t('Hai', 'Active') },
                      { value: 'Completed', label: t('Imekamilika', 'Completed') },
                    ],
                  },
                ]}
                toolbarRight={
                  <button type="button" onClick={() => setKibaluaOpen(true)} className="btn-secondary text-xs py-1 px-2.5 shrink-0">
                    <Clock size={13} /> {t('Sajili Kibalua Mpya', 'New Kibalua')}
                  </button>
                }
                emptyText={t('Hakuna kibarua hai kwa sasa.', 'No casual kibalua engagements active.')}
                onRowClick={k => setAccountTarget({ kibalua: k, boatId: k.boatId, name: k.fishermanName, phone: k.phone })}
                columns={[
                  {
                    id: 'code',
                    header: t('Namba & Jina', 'Kibalua & Name'),
                    accessorKey: 'fishermanName',
                    cell: ({ row }) => {
                      const k = row.original
                      return (
                        <TableStack
                          title={k.fishermanName}
                          sub={<TableCode>{k.no || 'KIB-' + k.id.slice(0, 6)}</TableCode>}
                        />
                      )
                    },
                  },
                  { id: 'boatName', header: t('Boti', 'Boat'), accessorKey: 'boatName' },
                  {
                    id: 'duration',
                    header: t('Kipindi & Siku', 'Duration & Days'),
                    accessorKey: 'durationDays',
                    cell: ({ row }) => {
                      const k = row.original
                      return <TableStack mono title={`${k.durationDays} ${t('siku', 'days')}`} sub={`${k.startDate} → ${k.endDate}`} />
                    },
                  },
                  {
                    id: 'dailyRate',
                    header: t('Kiwango kwa Siku', 'Daily Rate'),
                    accessorKey: 'dailyRate',
                    cell: ({ row }) => <span className="font-mono text-xs whitespace-nowrap">{tzs(row.original.dailyRate)}/siku</span>,
                  },
                  {
                    id: 'gross',
                    header: t('Jumla & Advance', 'Gross & Advance'),
                    accessorFn: k => k.grossPayable || k.dailyRate * k.durationDays,
                    cell: ({ row }) => {
                      const k = row.original
                      return (
                        <TableStack
                          mono
                          title={tzs(k.grossPayable || k.dailyRate * k.durationDays)}
                          sub={k.advancePaid > 0 ? `Adv: -${tzs(k.advancePaid)}` : null}
                        />
                      )
                    },
                  },
                  {
                    id: 'remaining',
                    header: t('Salio Lililobaki', 'Net Remaining'),
                    meta: { align: 'right', nowrap: true },
                    accessorFn: k => k.remainingPayable ?? (k.dailyRate * k.durationDays - (k.advancePaid || 0)),
                    cell: ({ row }) => {
                      const k = row.original
                      const netRem = k.remainingPayable ?? (k.dailyRate * k.durationDays - (k.advancePaid || 0))
                      return <b className="font-mono text-xs text-blue-700 tabular-nums">{tzs(netRem)}</b>
                    },
                  },
                  {
                    id: 'status',
                    header: t('Hali', 'Status'),
                    accessorKey: 'status',
                    cell: ({ row }) => (
                      <Badge variant={row.original.status === 'Active' ? 'amber' : 'neutral'}>
                        {row.original.status}
                      </Badge>
                    ),
                  },
                  {
                    id: 'actions',
                    header: t('Vitendo', 'Actions'),
                    meta: { align: 'right', nowrap: true },
                    cell: ({ row }) => {
                      const k = row.original
                      const netRem = k.remainingPayable ?? (k.dailyRate * k.durationDays - (k.advancePaid || 0))
                      return (
                        <div className="inline-flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setAccountTarget({ kibalua: k, boatId: k.boatId, name: k.fishermanName, phone: k.phone })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-blue-600 hover:text-white text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                          >
                            {t('Akaunti', 'Account')}
                          </button>
                          {k.status === 'Active' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSettleKibalua(k)
                                setKibaluaSettleForm({
                                  finalPayment: String(netRem),
                                  method: 'Cash',
                                  notes: 'Kibalua completion settlement',
                                })
                              }}
                              className="btn-primary text-xs py-1 px-2.5 bg-emerald-600 hover:bg-emerald-700 whitespace-nowrap"
                            >
                              <CheckCircle2 size={12} /> {t('Kamilisha', 'Settle')}
                            </button>
                          )}
                        </div>
                      )
                    },
                  },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Wavuvi Huru & Wasambazaji */}
      {tab === 'independent' && (
        <div className="flex flex-col gap-4">
          <div className="card bg-blue-50/50 border border-blue-200 p-4">
            <div className="flex items-start gap-3">
              <Compass size={20} className="text-blue-600 shrink-0 mt-0.5" />
              <div className="text-xs">
                <b className="text-blue-900 block text-sm">
                  {t('Wavuvi Huru & Wasambazaji wa Nje (Independent & External Sourcing)', 'Independent Fishers & External Fish Sourcing')}
                </b>
                <p className="text-blue-800 mt-1 m-0">
                  {t(
                    'Hawa ni wavuvi au wamiliki wa vyombo huru wanaouza samaki moja kwa moja kwenye kituo chako cha mapokezi bila kuwa sehemu ya mabaharia wa kampuni. Wanapokea malipo kupitia vocha au malipo ya moja kwa moja.',
                    'These are independent boat owners or fishers who deliver catch to your landing site. They operate independently and receive payment per catch delivery without being on company payroll.'
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Mobile Independent Fishers (< md) */}
          <div className="md:hidden flex flex-col gap-2.5">
            {suppliers.filter(sup => sup.source_type === 'independent' || !sup.source_type || sup.cat?.toLowerCase().includes('individual')).map(sup => {
              const stmt = supAccountStatement(s, sup.id)
              return (
                <div
                  key={sup.id}
                  onClick={() => setAccountTarget({ sup, supId: sup.id, name: sup.name, phone: sup.phone })}
                  className="mobile-card flex items-center justify-between gap-2.5 cursor-pointer hover:border-blue-300 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-800 font-bold flex items-center justify-center text-xs border border-slate-300 shrink-0">
                      {sup.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <b className="text-sm text-slate-900 block leading-snug break-words">{sup.name}</b>
                      <span className="text-[11px] text-slate-500 block leading-snug break-words">{sup.boat || 'MV Furaha'} · {sup.site}</span>
                      <span className="text-[11px] font-mono text-slate-400">{sup.phone}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <b className={`font-mono text-xs block whitespace-nowrap ${stmt.netBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {tzs(stmt.netBalance)}
                    </b>
                    <span className="text-[10.5px] font-bold text-blue-700">{t('Akaunti →', 'Account →')}</span>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={suppliers.filter(sup => sup.source_type === 'independent' || !sup.source_type || sup.cat?.toLowerCase().includes('individual'))}
              filterTitle={t('Vichujio vya Wavuvi Huru', 'Filters')}
              filterSubtitle={t('Tafuta na uchuje wavuvi huru wanaouza samaki mwaloni', 'Search and filter independent fishers and boat suppliers')}
              searchPlaceholder={t('Tafuta jina la mvuvi, boti, mwalo au simu...', 'Search fisherman name, boat, landing site or phone...')}
              searchAccessor={sup => `${sup.name} ${sup.no || ''} ${sup.boat || ''} ${sup.site || ''} ${sup.phone || ''}`}
              filters={[
                {
                  key: 'site',
                  label: t('Mialo Yote', 'All Landing Sites'),
                  accessor: sup => sup.site || '',
                  options: allLandingSites.map(st => ({ value: st, label: st })),
                },
              ]}
              onRowClick={sup => setAccountTarget({ sup, supId: sup.id, name: sup.name, phone: sup.phone })}
              columns={[
                {
                  id: 'code',
                  header: t('Namba #', 'Code #'),
                  accessorFn: sup => sup.no || 'SUP-' + sup.id.slice(0, 6),
                  cell: ({ row }) => <TableCode>{row.original.no || 'SUP-' + row.original.id.slice(0, 6)}</TableCode>,
                },
                {
                  id: 'name',
                  header: t('Jina la Mvuvi Huru', 'Fisher Name'),
                  accessorKey: 'name',
                  cell: ({ row }) => {
                    const sup = row.original
                    return (
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-800 font-bold flex items-center justify-center text-xs border border-slate-300 shrink-0">
                          {sup.name.slice(0, 2).toUpperCase()}
                        </div>
                        <TableStack title={sup.name} sub={sup.phone} />
                      </div>
                    )
                  },
                },
                {
                  id: 'cat',
                  header: t('Uainishaji', 'Classification'),
                  accessorFn: sup => sup.cat || t('Mvuvi Huru', 'Independent Fisherman'),
                  cell: ({ row }) => (
                    <Badge variant="neutral">{row.original.cat || t('Mvuvi Huru', 'Independent Fisherman')}</Badge>
                  ),
                },
                {
                  id: 'boat',
                  header: t('Boti / Chombo', 'Vessel / Boat'),
                  accessorFn: sup => sup.boat || 'MV Furaha',
                },
                {
                  id: 'site',
                  header: t('Mwalo Mkuu', 'Landing Site'),
                  accessorKey: 'site',
                },
                {
                  id: 'balance',
                  header: t('Salio Halisi', 'Net Balance'),
                  meta: { align: 'right', nowrap: true },
                  accessorFn: sup => supAccountStatement(s, sup.id).netBalance,
                  cell: ({ row }) => {
                    const stmt = supAccountStatement(s, row.original.id)
                    return (
                      <b className={`font-mono text-xs tabular-nums ${stmt.netBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {tzs(stmt.netBalance)}
                      </b>
                    )
                  },
                },
                {
                  id: 'actions',
                  header: t('Akaunti', 'Account'),
                  meta: { align: 'right', nowrap: true },
                  cell: ({ row }) => {
                    const sup = row.original
                    return (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation()
                          setAccountTarget({ sup, supId: sup.id, name: sup.name, phone: sup.phone })
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                      >
                        {t('Fungua Akaunti', 'Account')} <ChevronRight size={12} />
                      </button>
                    )
                  },
                },
              ]}
            />
          </div>
        </div>
      )}

      {/* Tab 3: Boti za Kampuni */}
      {tab === 'boats' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {boats.map(b => {
              const bCrew = crewAssignments.filter(c => c.boatId === b.id && c.status === 'Active')
              const bKibalua = kibaluaList.filter(k => k.boatId === b.id && k.status === 'Active')
              return (
                <div key={b.id} className="card flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div>
                        <b className="text-base text-slate-900 block">{b.name}</b>
                        <span className="text-xs font-mono text-slate-400">{b.code || b.regNo}</span>
                      </div>
                      <Badge variant={b.operationalStatus === 'Ready for Fishing' ? 'green' : 'amber'}>
                        {b.operationalStatus || b.status || 'Active'}
                      </Badge>
                    </div>

                    <div className="py-3 flex flex-col gap-2 text-xs">
                      <div className="flex justify-between gap-3 text-slate-600">
                        <span className="shrink-0">{t('Nahodha Mkuu:', 'Captain:')}</span>
                        <b className="text-slate-800 text-right">{b.captain || t('Hajateuliwa', 'Unassigned')}</b>
                      </div>
                      <div className="flex justify-between gap-3 text-slate-600">
                        <span className="shrink-0">{t('Injini:', 'Engine:')}</span>
                        <span className="font-mono text-slate-700 text-right">{b.engine || 'Yamaha 40HP'}</span>
                      </div>
                      <div className="flex justify-between gap-3 text-slate-600">
                        <span className="shrink-0">{t('Kituo cha Mwalo:', 'Landing Base:')}</span>
                        <span className="text-slate-700 text-right">{b.landingSite || b.site}</span>
                      </div>
                      <div className="flex justify-between gap-3 text-slate-600">
                        <span className="shrink-0">{t('Jumla ya Samaki:', 'Total Catch:')}</span>
                        <b className="font-mono text-blue-700 text-right tabular-nums">{f(b.totalKg || 0)} kg</b>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 font-mono">
                      {bCrew.length} {t('mabaharia', 'crew')} · {bKibalua.length} {t('vibarua', 'kibalua')}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openBoatInFleet(b.id, 'accounts')}
                        className="text-slate-600 hover:text-blue-700 font-semibold"
                      >
                        {t('Akaunti', 'Accounts')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBoatId(b.id)
                          setTab('company')
                        }}
                        className="text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5"
                      >
                        {t('Tazama Wavuvi', 'View Crew')} <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Tab 4: Financials & Advances */}
      {tab === 'financials' && (
        <div className="flex flex-col gap-4">
          <div className="card p-4">
            <h3 className="text-sm font-bold text-slate-800 mb-2">
              {t('Daftari la Mikopo & Madeni ya Mabaharia (Fisherman Ledger)', 'Fisherman Advances & Operational Accounts')}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {t(
                'Bonyeza jina la baharia yeyote kuona taarifa zake kamili za samaki, mafuta, kibalua na malipo.',
                'Click any fisherman to inspect their full statement, advances, fuel debt, kibalua & catch settlements.'
              )}
            </p>

            {/* Mobile Financials Cards (< md) */}
            <div className="md:hidden flex flex-col gap-2.5">
              {crewAssignments.map(c => {
                const acct = resolveFishermanAccount(s, {
                  assignment: c,
                  boatId: c.boatId,
                  supId: c.supId,
                  name: c.fishermanName,
                  phone: c.phone,
                  nida: c.nida,
                })
                return (
                  <div
                    key={c.id}
                    onClick={() => setAccountTarget({ assignment: c, boatId: c.boatId, supId: c.supId, name: c.fishermanName, phone: c.phone, nida: c.nida })}
                    className="mobile-card flex items-center justify-between gap-2.5 cursor-pointer hover:border-blue-300 transition"
                  >
                    <div className="min-w-0">
                      <b className="text-sm text-slate-900 block leading-snug break-words">{c.fishermanName}</b>
                      <span className="text-[11px] text-slate-500 block leading-snug break-words">{c.boatName} · {c.accountType || 'Permanent'}</span>
                      <span className="text-[11px] font-mono text-slate-400">{c.phone}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <b className={`font-mono text-sm block whitespace-nowrap tabular-nums ${acct.netPersonalBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {tzs(acct.netPersonalBalance)}
                      </b>
                      <span className="text-[10.5px] font-bold text-blue-700">{t('Akaunti →', 'Account →')}</span>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="hidden md:block">
              <DataTable
                data={crewAssignments}
                filterTitle={t('Vichujio vya Mizania', 'Filters')}
                filterSubtitle={t('Tafuta na uchuje akaunti za mabaharia na madeni yao', 'Search and filter crew ledger accounts and advances')}
                searchPlaceholder={t('Tafuta jina la baharia, boti au simu...', 'Search crew name, vessel or phone...')}
                searchAccessor={c => `${c.fishermanName} ${c.boatName || ''} ${c.phone || ''} ${c.rateAgreement || ''}`}
                filters={[
                  {
                    key: 'boatId',
                    label: t('Boti Zote', 'All Vessels'),
                    options: boats.map(b => ({ value: b.id, label: b.name })),
                  },
                ]}
                onRowClick={c =>
                  setAccountTarget({
                    assignment: c,
                    boatId: c.boatId,
                    supId: c.supId,
                    name: c.fishermanName,
                    phone: c.phone,
                    nida: c.nida,
                  })
                }
                columns={[
                  {
                    id: 'name',
                    header: t('Mvuvi / Baharia', 'Fisherman'),
                    accessorKey: 'fishermanName',
                    cell: ({ row }) => <TableStack title={row.original.fishermanName} sub={row.original.phone} />,
                  },
                  { id: 'boatName', header: t('Boti', 'Boat'), accessorKey: 'boatName' },
                  {
                    id: 'agreement',
                    header: t('Aina ya Mkataba', 'Agreement'),
                    accessorFn: c => c.rateAgreement || c.accountType || 'Permanent',
                    cell: ({ row }) => <Badge variant="neutral">{row.original.rateAgreement || row.original.accountType || 'Permanent'}</Badge>,
                  },
                  {
                    id: 'fishKibalua',
                    header: t('Samaki / Kibalua', 'Fish / Kibalua'),
                    meta: { align: 'right', nowrap: true },
                    accessorFn: c => {
                      const acct = resolveFishermanAccount(s, {
                        assignment: c,
                        boatId: c.boatId,
                        supId: c.supId,
                        name: c.fishermanName,
                        phone: c.phone,
                        nida: c.nida,
                      })
                      return (acct.directStatement?.fishOwed || 0) + acct.activeKibaluaDue
                    },
                    cell: ({ row }) => {
                      const c = row.original
                      const acct = resolveFishermanAccount(s, {
                        assignment: c,
                        boatId: c.boatId,
                        supId: c.supId,
                        name: c.fishermanName,
                        phone: c.phone,
                        nida: c.nida,
                      })
                      return (
                        <span className="font-mono text-xs">
                          {tzs((acct.directStatement?.fishOwed || 0) + acct.activeKibaluaDue)}
                        </span>
                      )
                    },
                  },
                  {
                    id: 'fuelMaint',
                    header: t('Madeni Mafuta', 'Fuel / Maint'),
                    meta: { align: 'right', nowrap: true },
                    accessorFn: c =>
                      resolveFishermanAccount(s, {
                        assignment: c,
                        boatId: c.boatId,
                        supId: c.supId,
                        name: c.fishermanName,
                        phone: c.phone,
                        nida: c.nida,
                      }).directStatement?.totalDebt || 0,
                    cell: ({ row }) => {
                      const c = row.original
                      const acct = resolveFishermanAccount(s, {
                        assignment: c,
                        boatId: c.boatId,
                        supId: c.supId,
                        name: c.fishermanName,
                        phone: c.phone,
                        nida: c.nida,
                      })
                      return <span className="font-mono text-xs text-amber-700">{tzs(acct.directStatement?.totalDebt || 0)}</span>
                    },
                  },
                  {
                    id: 'netBalance',
                    header: t('Salio Halisi', 'Net Balance'),
                    meta: { align: 'right', nowrap: true },
                    accessorFn: c =>
                      resolveFishermanAccount(s, {
                        assignment: c,
                        boatId: c.boatId,
                        supId: c.supId,
                        name: c.fishermanName,
                        phone: c.phone,
                        nida: c.nida,
                      }).netPersonalBalance,
                    cell: ({ row }) => {
                      const c = row.original
                      const acct = resolveFishermanAccount(s, {
                        assignment: c,
                        boatId: c.boatId,
                        supId: c.supId,
                        name: c.fishermanName,
                        phone: c.phone,
                        nida: c.nida,
                      })
                      return (
                        <b className={`font-mono text-xs tabular-nums ${acct.netPersonalBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {tzs(acct.netPersonalBalance)}
                        </b>
                      )
                    },
                  },
                  {
                    id: 'actions',
                    header: t('Akaunti', 'Account'),
                    meta: { align: 'right', nowrap: true },
                    cell: ({ row }) => {
                      const c = row.original
                      return (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation()
                            setAccountTarget({
                              assignment: c,
                              boatId: c.boatId,
                              supId: c.supId,
                              name: c.fishermanName,
                              phone: c.phone,
                              nida: c.nida,
                            })
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                        >
                          {t('Fungua Akaunti', 'Account')} <ChevronRight size={12} />
                        </button>
                      )
                    },
                  },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Assign Boat Crew */}
      {assignOpen && (
        <Modal
          title={t('Pangia Baharia au Nahodha Kazi', 'Assign Fisherman to Vessel')}
          subtitle={t('Chagua boti na sajili jukumu lake', 'Select company boat and set crew position')}
          onClose={() => setAssignOpen(false)}
        >
          <div className="flex flex-col gap-3.5 text-xs">
            <Field label={t('Chagua Boti ya Kampuni *', 'Select Vessel *')}>
              <select
                value={assignForm.boatId}
                onChange={e => setAssignForm({ ...assignForm, boatId: e.target.value })}
                className="input-field font-bold"
              >
                {boats.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code || b.regNo})
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label={t('Mvuvi / Baharia *', 'Fisherman / Crew *')}
              hint={
                suppliers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = assignForm.fisherMode === 'existing' ? 'new' : 'existing'
                      const firstSup = suppliers[0]
                      setAssignForm({
                        ...assignForm,
                        fisherMode: nextMode,
                        supId: nextMode === 'existing' ? (assignForm.supId || firstSup?.id || '') : '',
                        fishermanName: nextMode === 'existing' ? (firstSup?.name || '') : '',
                        phone: nextMode === 'existing' ? (firstSup?.phone || '') : '',
                        nida: nextMode === 'existing' ? (firstSup?.nida || '') : '',
                      })
                    }}
                    className="text-blue-700 hover:underline font-bold text-[11px]"
                  >
                    {assignForm.fisherMode === 'existing' ? t('+ Andika Mvuvi Mpya', '+ New Fisherman') : t('Chagua aliyesajiliwa', 'Pick existing fisher')}
                  </button>
                )
              }
            >
              {assignForm.fisherMode === 'existing' && suppliers.length > 0 ? (
                <select
                  value={assignForm.supId}
                  onChange={e => {
                    const sup = suppliers.find(x => x.id === e.target.value)
                    setAssignForm({
                      ...assignForm,
                      supId: e.target.value,
                      fishermanName: sup?.name || '',
                      phone: sup?.phone || assignForm.phone,
                      nida: sup?.nida || assignForm.nida,
                    })
                  }}
                  className="input-field font-semibold"
                >
                  {suppliers.map(sup => (
                    <option key={sup.id} value={sup.id}>{sup.name} ({sup.phone || sup.no})</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder={t('mf. Juma Ramadhani', 'e.g. Juma Ramadhani')}
                  value={assignForm.fishermanName}
                  onChange={e => setAssignForm({ ...assignForm, fishermanName: e.target.value })}
                  className="input-field font-bold"
                />
              )}
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('Cheo / Jukumu', 'Position / Role')}>
                <select
                  value={assignForm.position}
                  onChange={e => setAssignForm({ ...assignForm, position: e.target.value })}
                  className="input-field"
                >
                  <option value="Captain">{t('Nahodha (Captain)', 'Captain')}</option>
                  <option value="Crew">{t('Baharia (Crew Member)', 'Crew Member')}</option>
                  <option value="Engine & Nets">{t('Fundi Injini & Nyavu', 'Engine & Nets')}</option>
                  <option value="First Mate / Net Handler">{t('Msaidizi wa Nahodha / Mpiga Nyavu', 'First Mate / Net Handler')}</option>
                  <option value="Boat Steersman / Navigator">{t('Mwelekezaji / Usukani', 'Boat Steersman / Navigator')}</option>
                  <option value="Light Operator (Dagaa Night Fishing)">{t('Mhudumu wa Taa (Dagaa)', 'Light Operator (Dagaa)')}</option>
                </select>
              </Field>

              <Field label={t('Aina ya Ajira', 'Engagement Agreement')}>
                <select
                  value={assignForm.accountType}
                  onChange={e => setAssignForm({ ...assignForm, accountType: e.target.value })}
                  className="input-field"
                >
                  <option value="Permanent">{t('Mbaharia wa Kudumu', 'Permanent Employee')}</option>
                  <option value="Seasonal">{t('Wa Msimu (Seasonal)', 'Seasonal')}</option>
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('Namba ya Simu', 'Phone Number')}>
                <input
                  type="tel"
                  placeholder="0754 123 456"
                  value={assignForm.phone}
                  onChange={e => setAssignForm({ ...assignForm, phone: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>

              <Field label={t('Kitambulisho cha Taifa (NIDA)', 'National ID (NIDA)')}>
                <input
                  type="text"
                  placeholder="19900101-..."
                  value={assignForm.nida}
                  onChange={e => setAssignForm({ ...assignForm, nida: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setAssignOpen(false)} className="btn-secondary justify-center min-h-[44px]">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={!(assignForm.fisherMode === 'existing' ? assignForm.supId : assignForm.fishermanName.trim()) || !assignForm.boatId}
                onClick={handleCreateAssignment}
                className="btn-primary justify-center min-h-[44px]"
              >
                {t('Thibitisha Baharia', 'Confirm Assignment')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: New Kibalua Engagement */}
      {kibaluaOpen && (
        <Modal
          title={t('Sajili Kibarua wa Msimu (Kibalua)', 'Casual Fishing Trip (Kibalua)')}
          subtitle={t('Weka makubaliano ya siku na ujira', 'Record short-term trip agreement and daily rate')}
          onClose={() => setKibaluaOpen(false)}
        >
          <div className="flex flex-col gap-4">
            <Field label={t('Boti ya Kazi', 'Assigned Boat')}>
              <select
                value={kibaluaForm.boatId}
                onChange={e => setKibaluaForm({ ...kibaluaForm, boatId: e.target.value })}
                className="input-field"
              >
                {boats.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code || b.regNo})
                  </option>
                ))}
              </select>
            </Field>

            <Field label={t('Jina la Kibarua', 'Casual Fisher Name')}>
              <input
                type="text"
                placeholder={t('mf. Ally Bakari', 'e.g. Ally Bakari')}
                value={kibaluaForm.fishermanName}
                onChange={e => setKibaluaForm({ ...kibaluaForm, fishermanName: e.target.value })}
                className="input-field"
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('Idadi ya Siku', 'Duration (Days)')}>
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={kibaluaForm.durationDays}
                  onChange={e => setKibaluaForm({ ...kibaluaForm, durationDays: +e.target.value || 1 })}
                  className="input-field font-mono"
                />
              </Field>

              <Field label={t('Kiwango kwa Siku (TZS)', 'Daily Rate (TZS)')}>
                <input
                  type="number"
                  step="1000"
                  value={kibaluaForm.dailyRate}
                  onChange={e => setKibaluaForm({ ...kibaluaForm, dailyRate: +e.target.value || 0 })}
                  className="input-field font-mono"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('Advance / Malipo ya Awali', 'Advance Paid')}>
                <input
                  type="number"
                  step="1000"
                  value={kibaluaForm.advancePaid}
                  onChange={e => setKibaluaForm({ ...kibaluaForm, advancePaid: +e.target.value || 0 })}
                  className="input-field font-mono"
                />
              </Field>

              <Field label={t('Namba ya Simu', 'Phone Number')}>
                <input
                  type="tel"
                  placeholder="0765..."
                  value={kibaluaForm.phone}
                  onChange={e => setKibaluaForm({ ...kibaluaForm, phone: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg text-xs font-mono flex justify-between">
              <span className="text-slate-500">{t('Jumla ya Mkataba:', 'Total Contract:')}</span>
              <b className="text-slate-900">{tzs(kibaluaForm.dailyRate * kibaluaForm.durationDays)}</b>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setKibaluaOpen(false)} className="btn-secondary justify-center min-h-[44px]">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={!kibaluaForm.fishermanName.trim() || !kibaluaForm.boatId}
                onClick={handleCreateKibalua}
                className="btn-primary justify-center min-h-[44px]"
              >
                {t('Hifadhi Kibalua', 'Save Kibalua')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: Settle Kibalua */}
      {settleKibalua && (
        <Modal
          title={t('Kamilisha Malipo ya Kibalua', 'Settle Casual Engagement')}
          subtitle={`${settleKibalua.fishermanName} · ${settleKibalua.boatName}`}
          onClose={() => setSettleKibalua(null)}
        >
          <div className="flex flex-col gap-4">
            <div className="p-3 bg-blue-50 rounded-lg text-xs flex flex-col gap-1">
              <div className="flex justify-between">
                <span className="text-slate-600">{t('Jumla ya Ujira:', 'Gross Pay:')}</span>
                <b className="font-mono">{tzs(settleKibalua.dailyRate * settleKibalua.durationDays)}</b>
              </div>
              <div className="flex justify-between text-rose-600">
                <span>{t('Advance Iliyotolewa:', 'Advance Deducted:')}</span>
                <span className="font-mono">-{tzs(settleKibalua.advancePaid || 0)}</span>
              </div>
              <div className="flex justify-between border-t border-blue-200 pt-1 font-bold text-blue-900">
                <span>{t('Salio Halisi la Kulipwa:', 'Net Due:')}</span>
                <span className="font-mono">
                  {tzs(settleKibalua.dailyRate * settleKibalua.durationDays - (settleKibalua.advancePaid || 0))}
                </span>
              </div>
            </div>

            <Field label={t('Kiasi Kinacholipwa Sasa (TZS)', 'Amount Paid Now')}>
              <input
                type="number"
                value={kibaluaSettleForm.finalPayment}
                onChange={e => setKibaluaSettleForm({ ...kibaluaSettleForm, finalPayment: e.target.value })}
                className="input-field font-mono font-bold"
              />
            </Field>

            <Field label={t('Njia ya Malipo', 'Payment Method')}>
              <select
                value={kibaluaSettleForm.method}
                onChange={e => setKibaluaSettleForm({ ...kibaluaSettleForm, method: e.target.value })}
                className="input-field"
              >
                <option value="Cash">{t('Pesa Taslimu (Cash)', 'Cash Voucher')}</option>
                <option value="M-Pesa (Mobile Money)">M-Pesa</option>
                <option value="Airtel Money">Airtel Money</option>
              </select>
            </Field>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setSettleKibalua(null)} className="btn-secondary justify-center min-h-[44px]">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleSettleKibalua}
                className="btn-primary justify-center min-h-[44px] bg-emerald-600 hover:bg-emerald-700"
              >
                {t('Thibitisha Malipo', 'Confirm Payment')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: Register Boat */}
      {boatOpen && (
        <Modal
          title={t('Sajili Boti Mpya ya Kampuni', 'Register New Vessel')}
          subtitle={t('Weka maelezo ya chombo, injini, nahodha na kituo cha mwalo (BMU)', 'Add vessel specs, engine, captain and BMU landing site')}
          onClose={() => setBoatOpen(false)}
          maxWidth="max-w-lg"
        >
          <div className="flex flex-col gap-3.5 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <Field label={t('Kodi ya Boti (mf. MT-012)', 'Boat Code')}>
                <input
                  type="text"
                  placeholder="MT-012"
                  value={boatForm.code}
                  onChange={e => setBoatForm({ ...boatForm, code: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>
              <Field label={t('Namba ya Usajili', 'Registration No.')}>
                <input
                  type="text"
                  placeholder="TZ-MWZ-012"
                  value={boatForm.regNo}
                  onChange={e => setBoatForm({ ...boatForm, regNo: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>
            </div>

            <Field label={t('Jina la Boti *', 'Boat Name *')}>
              <input
                type="text"
                placeholder={t('mf. MV Ushindi III', 'e.g. MV Ushindi III')}
                value={boatForm.name}
                onChange={e => setBoatForm({ ...boatForm, name: e.target.value })}
                className="input-field font-bold"
              />
            </Field>

            <Field
              label={t('Kituo / Mwalo (BMU) *', 'Landing Site / BMU *')}
              hint={
                <button
                  type="button"
                  onClick={() => setBoatForm(prev => ({ ...prev, siteMode: prev.siteMode === 'new' ? 'existing' : 'new' }))}
                  className="text-blue-700 hover:underline font-bold text-[11px]"
                >
                  {boatForm.siteMode === 'new' ? t('Chagua uliopo', 'Pick existing') : t('+ Unda Mwalo Mpya', '+ New Landing Site')}
                </button>
              }
            >
              {boatForm.siteMode === 'existing' ? (
                <select
                  value={boatForm.landingSite}
                  onChange={e => {
                    if (e.target.value === '__NEW_SITE__') {
                      setBoatForm({ ...boatForm, siteMode: 'new', newLandingSite: '' })
                    } else {
                      setBoatForm({ ...boatForm, landingSite: e.target.value })
                    }
                  }}
                  className="input-field"
                >
                  {allLandingSites.map(siteName => (
                    <option key={siteName} value={siteName}>{siteName}</option>
                  ))}
                  <option value="__NEW_SITE__">+ {t('Unda Kituo / Mwalo Mpya...', 'Create New BMU Site...')}</option>
                </select>
              ) : (
                <input
                  type="text"
                  placeholder={t('Andika jina la mwalo mpya...', 'Enter new BMU landing site...')}
                  value={boatForm.newLandingSite}
                  onChange={e => setBoatForm({ ...boatForm, newLandingSite: e.target.value })}
                  className="input-field font-semibold"
                />
              )}
            </Field>

            <Field
              label={t('Nahodha Mkuu / Mmiliki', 'Captain / Owner')}
              hint={
                suppliers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBoatForm(prev => ({ ...prev, captainMode: prev.captainMode === 'existing' ? 'new' : 'existing', captainSupId: prev.captainSupId || suppliers[0]?.id || '' }))}
                    className="text-blue-700 hover:underline font-bold text-[11px]"
                  >
                    {boatForm.captainMode === 'existing' ? t('+ Andika Nahodha Mpya', '+ New Captain') : t('Chagua mvuvi aliyepo', 'Pick existing fisher')}
                  </button>
                )
              }
            >
              {boatForm.captainMode === 'existing' && suppliers.length > 0 ? (
                <select
                  value={boatForm.captainSupId}
                  onChange={e => setBoatForm({ ...boatForm, captainSupId: e.target.value })}
                  className="input-field font-semibold"
                >
                  {suppliers.map(sup => (
                    <option key={sup.id} value={sup.id}>{sup.name} ({sup.phone || sup.no})</option>
                  ))}
                </select>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder={t('Jina la Nahodha', 'Captain Name')}
                    value={boatForm.captain}
                    onChange={e => setBoatForm({ ...boatForm, captain: e.target.value })}
                    className="input-field"
                  />
                  <input
                    type="tel"
                    placeholder={t('Simu (+255 7XX...)', 'Phone (+255 7XX...)')}
                    value={boatForm.captainPhone}
                    onChange={e => setBoatForm({ ...boatForm, captainPhone: e.target.value })}
                    className="input-field font-mono"
                  />
                </div>
              )}
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Field label={t('Aina ya Injini', 'Engine Model')}>
                <input
                  type="text"
                  placeholder="Yamaha 40HP"
                  value={boatForm.engine}
                  onChange={e => setBoatForm({ ...boatForm, engine: e.target.value })}
                  className="input-field"
                />
              </Field>

              <Field label={t('Umiliki wa Boti', 'Ownership Type')}>
                <select
                  value={boatForm.ownerType}
                  onChange={e => setBoatForm({ ...boatForm, ownerType: e.target.value })}
                  className="input-field"
                >
                  <option value="Company-managed">{t('Boti ya Kampuni', 'Company-managed')}</option>
                  <option value="Independent Owner">{t('Mmiliki Huru / Mvuvi', 'Independent Owner')}</option>
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setBoatOpen(false)} className="btn-secondary justify-center min-h-[44px]">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={!boatForm.name.trim()}
                onClick={handleAddBoat}
                className="btn-primary justify-center min-h-[44px]"
              >
                {t('Hifadhi Boti', 'Save Vessel')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      <FishermanAccountModal
        accountTarget={accountTarget}
        onClose={() => setAccountTarget(null)}
        onOpenBoat={(bId, subTab) => openBoatInFleet(bId, subTab || 'overview')}
      />
    </div>
  )
}
