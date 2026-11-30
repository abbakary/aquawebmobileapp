import React, { useState, useMemo } from 'react'
import {
  Anchor,
  Ship,
  Phone,
  DollarSign,
  Fuel as FuelIcon,
  Wrench,
  Clock,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  UserCheck,
  AlertCircle,
  Scale,
  ArrowRight,
  LogOut,
  KeyRound
} from 'lucide-react'
import {
  useS,
  supBal,
  supAccountStatement,
  supPurchaseStatus,
  batchDeduction,
  tot,
  today
} from '../store'
import { Modal, Field, Badge, f, tzs } from '../ui'
import DataTable, { TableCode } from '../components/DataTable'
import { FuelIssueModal } from './SharedForms'

const normStr = v => String(v || '').trim().toLowerCase()
const normPhone = v => String(v || '').replace(/\D+/g, '').slice(-9)

/**
 * Resolves a fisherman's unified profile, linked supplier ledger,
 * boat crew assignments, kibalua contracts, and real-time balance.
 */
export function resolveFishermanAccount(s, target = {}) {
  const suppliers = s?.suppliers || []
  const assignments = s?.boatCrewAssignments || []
  const kibaluas = s?.kibaluaEngagements || []
  const boats = s?.boats || []

  const rawAssignment = target.assignment || null
  const rawKibalua = target.kibalua || null
  const rawSup = target.sup || null

  const personName =
    target.name ||
    rawSup?.name ||
    rawAssignment?.fishermanName ||
    rawKibalua?.fishermanName ||
    ''
  const personPhone =
    target.phone ||
    rawSup?.phone ||
    rawAssignment?.phone ||
    rawKibalua?.phone ||
    ''
  const personNida =
    target.nida ||
    rawSup?.nida ||
    rawAssignment?.nida ||
    ''

  const targetNormName = normStr(personName)
  const targetNormPhone = normPhone(personPhone)

  // 1. Prefer a supplier whose name or phone actually matches this individual
  const directSup =
    rawSup ||
    suppliers.find(sup => targetNormName && normStr(sup.name) === targetNormName) ||
    (targetNormPhone
      ? suppliers.find(sup => normPhone(sup.phone) === targetNormPhone)
      : null) ||
    null

  // 2. Fallback supplier ID attached on the crew assignment (may be a shared boat/captain ledger)
  const fallbackSupId = target.supId || rawAssignment?.supId || ''
  const fallbackSup = fallbackSupId
    ? suppliers.find(sup => sup.id === fallbackSupId) || null
    : null

  const isSharedBoatLedger = Boolean(!directSup && fallbackSup)
  const effectiveSup = directSup || fallbackSup

  // 3. Match all crew assignments & kibalua engagements for this fisherman
  const personAssignments = assignments.filter(asg => {
    if (rawAssignment && asg.id === rawAssignment.id) return true
    if (targetNormName && normStr(asg.fishermanName) === targetNormName) return true
    if (targetNormPhone && normPhone(asg.phone) === targetNormPhone) return true
    if (directSup && asg.supId === directSup.id && normStr(asg.fishermanName) === normStr(directSup.name)) return true
    return false
  })

  const personKibaluas = kibaluas.filter(k => {
    if (rawKibalua && k.id === rawKibalua.id) return true
    if (targetNormName && normStr(k.fishermanName) === targetNormName) return true
    if (targetNormPhone && normPhone(k.phone) === targetNormPhone) return true
    return false
  })

  // 4. Primary boat associated with this person
  const primaryBoatId =
    target.boatId ||
    rawAssignment?.boatId ||
    rawKibalua?.boatId ||
    personAssignments.find(a => a.status === 'Active')?.boatId ||
    personAssignments[0]?.boatId ||
    personKibaluas[0]?.boatId ||
    boats.find(b => effectiveSup && (b.ownerId === effectiveSup.id || b.captainId === effectiveSup.id))?.id ||
    ''

  const primaryBoat = boats.find(b => b.id === primaryBoatId) || null

  // 5. Financial calculations
  const directStatement = directSup ? supAccountStatement(s, directSup.id) : null
  const sharedStatement = !directSup && fallbackSup ? supAccountStatement(s, fallbackSup.id) : null

  const activeKibaluaDue = personKibaluas
    .filter(k => k.status === 'Active')
    .reduce((sum, k) => {
      const rem =
        k.remainingPayable !== undefined
          ? +k.remainingPayable
          : (+k.dailyRate || 0) * (+k.durationDays || 0) - (+k.advancePaid || 0)
      return sum + Math.max(0, rem)
    }, 0)

  const kibaluaGrossTotal = personKibaluas.reduce(
    (sum, k) => sum + (+k.grossPayable || (+k.dailyRate || 0) * (+k.durationDays || 0)),
    0
  )
  const kibaluaAdvanceTotal = personKibaluas.reduce((sum, k) => sum + (+k.advancePaid || 0), 0)

  const assignmentBalance = personAssignments.reduce((sum, asg) => sum + (+asg.balance || 0), 0)
  const netPersonalBalance =
    (directStatement ? directStatement.netBalance : 0) + activeKibaluaDue - assignmentBalance

  return {
    personName: personName || effectiveSup?.name || 'Fisherman',
    personPhone: personPhone || effectiveSup?.phone || '',
    personNida: personNida || effectiveSup?.nida || '',
    directSup,
    fallbackSup,
    effectiveSup,
    isSharedBoatLedger,
    directStatement,
    sharedStatement,
    personAssignments,
    personKibaluas,
    activeKibaluaDue,
    kibaluaGrossTotal,
    kibaluaAdvanceTotal,
    assignmentBalance,
    netPersonalBalance,
    primaryBoatId,
    primaryBoat,
  }
}

export default function FishermanAccountModal({ accountTarget, onClose, onOpenBoat }) {
  const { s, a, t, spLabel, catLabel } = useS()
  const [section, setSection] = useState('overview') // 'overview' | 'ledger' | 'fuel_maint' | 'contracts'
  const [payOpen, setPayOpen] = useState(false)
  const [payAmt, setPayAmt] = useState('')
  const [payMethod, setPayMethod] = useState('M-Pesa (Mobile Money)')
  const [fuelModalOpen, setFuelModalOpen] = useState(false)
  const [settleKib, setSettleKib] = useState(null)
  const [kibSettleAmt, setKibSettleAmt] = useState('')
  const [kibSettleMethod, setKibSettleMethod] = useState('Cash')
  const [exitAssignment, setExitAssignment] = useState(null)
  const [exitForm, setExitForm] = useState({
    lastWorkingDate: today(),
    reason: 'Transferred / Resigned',
    outstandingAdvances: '0',
    unreturnedGear: 'None',
    notes: '',
  })

  const info = useMemo(() => {
    if (!accountTarget || !s) return null
    return resolveFishermanAccount(s, accountTarget)
  }, [accountTarget, s])

  if (!accountTarget || !info) return null

  const {
    personName,
    personPhone,
    personNida,
    directSup,
    fallbackSup,
    isSharedBoatLedger,
    directStatement,
    sharedStatement,
    personAssignments,
    personKibaluas,
    activeKibaluaDue,
    kibaluaGrossTotal,
    kibaluaAdvanceTotal,
    netPersonalBalance,
    primaryBoat,
  } = info

  const activeSup = directSup || (isSharedBoatLedger ? null : fallbackSup)
  const ledgerSup = directSup || fallbackSup
  const ledgerStatement = directStatement || sharedStatement

  const supPayments = ledgerSup ? (s.pays || []).filter(p => p.sup === ledgerSup.id) : []
  const purchaseRows = ledgerSup ? supPurchaseStatus(s, ledgerSup.id) : []
  const supFuelIssues = ledgerSup ? (s.fuelIssues || []).filter(fl => fl.supId === ledgerSup.id) : []
  const supWorkOrders = ledgerSup ? (s.maintenanceOrders || []).filter(m => m.supId === ledgerSup.id) : []
  const supSettlements = ledgerSup ? (s.settlements || []).filter(st => st.supId === ledgerSup.id) : []
  const totalPaidCash = supPayments.reduce((sum, p) => sum + (+p.amt || 0), 0)
  const fishPayableNow = activeSup ? supBal(s, activeSup.id) : 0

  const personAdvances = (s.advances || []).filter(
    adv =>
      (activeSup && adv.supId === activeSup.id) ||
      normStr(adv.fishermanName) === normStr(personName)
  )

  const activeAssignment = personAssignments.find(asg => asg.status === 'Active') || personAssignments[0] || null
  const currentUser = (s.staff || []).find(x => x.id === s.me)
  const canCreateLogin = currentUser?.role === 'Owner' || currentUser?.role === 'General Manager'
  const linkedLogin = (s.staff || []).find(u =>
    (activeSup && (u.fishermanId === activeSup.id || u.supId === activeSup.id)) ||
    (personPhone && normPhone(u.phone) && normPhone(u.phone) === normPhone(personPhone)) ||
    (personName && normStr(u.name) === normStr(personName) && (!primaryBoat || !u.assignedBoatId || u.assignedBoatId === primaryBoat.id))
  )

  const handleOpenCreateLogin = () => {
    const pos = activeAssignment?.position || (personKibaluas.length ? 'Kibalua' : 'Fisherman')
    const isCapt = normStr(pos).includes('captain') || normStr(pos).includes('nahodha')
    const prefill = {
      name: personName,
      phone: personPhone || '',
      role: isCapt ? 'Vessel Captain' : 'Fisherman / Crew',
      assignedBoatId: primaryBoat?.id || '',
      fishermanId: activeSup?.id || activeAssignment?.id || '',
      supId: activeSup?.id || '',
      memberPosition: pos,
      salary: isCapt ? '650000' : '420000',
    }
    try {
      sessionStorage.setItem('ft_new_staff_prefill', JSON.stringify(prefill))
    } catch {}
    onClose()
    window.dispatchEvent(new CustomEvent('aquacatch:create-staff-account', { detail: prefill }))
  }

  const handlePaySubmit = () => {
    if (!activeSup) return
    const val = Math.min(+payAmt || 0, Math.max(0, fishPayableNow))
    if (!(val > 0)) return
    a.pay(activeSup.id, val, payMethod)
    setPayOpen(false)
    setPayAmt('')
  }

  const handleSettleKibSubmit = () => {
    if (!settleKib) return
    a.completeKibaluaEngagement(settleKib.id, {
      finalPaymentPaid: +kibSettleAmt || 0,
      paymentMethod: kibSettleMethod,
      notes: `Settled from ${personName}'s individual account`,
    })
    setSettleKib(null)
  }

  const handleExitSubmit = () => {
    if (!exitAssignment) return
    a.processFishermanExit({
      assignmentId: exitAssignment.id,
      lastWorkingDate: exitForm.lastWorkingDate,
      reason: exitForm.reason,
      outstandingAdvances: +exitForm.outstandingAdvances || 0,
      unreturnedGear: exitForm.unreturnedGear || 'None',
      finalBalanceDue: Math.max(0, netPersonalBalance),
      notes: exitForm.notes,
    })
    setExitAssignment(null)
  }

  const subtitleParts = [
    activeAssignment
      ? `${activeAssignment.position} (${activeAssignment.accountType || 'Permanent'})`
      : personKibaluas.length > 0
        ? t('Mvuvi wa Muda (Kibalua)', 'Casual Fisher (Kibalua)')
        : activeSup
          ? (catLabel ? catLabel(activeSup.cat) : activeSup.cat)
          : t('Akaunti ya Mvuvi', 'Fisherman Account'),
    primaryBoat ? `${primaryBoat.code || primaryBoat.regNo} · ${primaryBoat.name}` : null,
    personPhone || null,
    personNida ? `NIDA: ${personNida}` : null,
  ].filter(Boolean)

  return (
    <>
      <Modal
        title={`${t('Akaunti Kamili ya Mvuvi:', 'Individual Fisherman Account:')} ${personName}`}
        subtitle={subtitleParts.join(' · ')}
        onClose={onClose}
        maxWidth="max-w-3xl"
      >
        <div className="flex flex-col gap-4 text-xs">
          {/* Quick Identity & Action Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-900 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-extrabold flex items-center justify-center text-sm shrink-0">
                {personName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <b className="text-sm text-white leading-snug break-words">{personName}</b>
                  {activeSup?.no && (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                      {activeSup.no}
                    </span>
                  )}
                  {activeAssignment && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold">
                      {activeAssignment.position}
                    </span>
                  )}
                  {linkedLogin && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 font-mono">
                      @{linkedLogin.username}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-300 block leading-snug break-words">
                  {primaryBoat
                    ? `${primaryBoat.name} (${primaryBoat.code || primaryBoat.regNo}) · ${primaryBoat.landingSite || ''}`
                    : activeSup?.site || t('Hajapangiwa boti rasmi', 'No vessel assigned')}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 w-full sm:w-auto">
              {primaryBoat && onOpenBoat && (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onOpenBoat(primaryBoat.id, 'accounts')
                  }}
                  className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-semibold inline-flex items-center justify-center text-center leading-tight gap-1 transition"
                >
                  <Ship size={12} className="shrink-0" /> {t('Fungua Boti', 'Open Boat')} <ExternalLink size={11} className="shrink-0" />
                </button>
              )}
              {personPhone && (
                <a
                  href={`tel:${personPhone.replace(/\s+/g, '')}`}
                  className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-semibold inline-flex items-center justify-center text-center leading-tight gap-1 no-underline transition"
                >
                  <Phone size={12} className="shrink-0" /> {t('Piga', 'Call')}
                </a>
              )}
              {primaryBoat && (
                <button
                  type="button"
                  onClick={() => setFuelModalOpen(true)}
                  className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold inline-flex items-center justify-center text-center leading-tight gap-1 transition"
                >
                  <FuelIcon size={12} className="shrink-0" /> {t('Toa Mafuta', 'Issue Fuel')}
                </button>
              )}
              {!linkedLogin && canCreateLogin && (
                <button
                  type="button"
                  onClick={handleOpenCreateLogin}
                  className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-bold inline-flex items-center justify-center text-center leading-tight gap-1 transition"
                >
                  <KeyRound size={12} className="shrink-0" /> {t('Fungua Login', 'Create Login')}
                </button>
              )}
              {fishPayableNow > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPayAmt(String(Math.round(fishPayableNow)))
                    setPayOpen(v => !v)
                  }}
                  className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold inline-flex items-center justify-center text-center leading-tight gap-1 transition"
                >
                  <CreditCard size={12} className="shrink-0" /> {t('Lipa Salio', 'Pay Balance')}
                </button>
              )}
            </div>
          </div>

          {/* Shared Boat Ledger Notice (when crew member uses captain/boat owner account) */}
          {isSharedBoatLedger && fallbackSup && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
              <AlertCircle size={15} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                <b>{t('Maelezo ya Uunganisho:', 'Account Link Note:')}</b>{' '}
                {t(
                  `Mbaharia huyu (${personName}) anapokea gawio lake (${activeAssignment?.rateAgreement || 'Catch Share'}) kupitia akaunti ya chombo inayosimamiwa na ${fallbackSup.name} (${fallbackSup.no || fallbackSup.id}).`,
                  `${personName} operates under ${activeAssignment?.rateAgreement || 'boat catch share'}, linked to the vessel settlement account of ${fallbackSup.name} (${fallbackSup.no || fallbackSup.id}).`
                )}
              </div>
            </div>
          )}

          {/* Inline Pay Balance Form */}
          {payOpen && activeSup && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div className="flex-1">
                <label className="text-[11px] font-bold text-emerald-900 block mb-1">
                  {t('Kiasi cha Kulipa (TZS)', 'Payment Amount (TZS)')} · {t('Anadai:', 'Max:')} {tzs(fishPayableNow)}
                </label>
                <input
                  type="number"
                  value={payAmt}
                  onChange={e => setPayAmt(e.target.value)}
                  className="input-field font-mono font-bold text-xs"
                />
              </div>
              <div className="w-full sm:w-44">
                <label className="text-[11px] font-bold text-emerald-900 block mb-1">
                  {t('Njia ya Malipo', 'Method')}
                </label>
                <select
                  value={payMethod}
                  onChange={e => setPayMethod(e.target.value)}
                  className="input-field text-xs"
                >
                  <option value="M-Pesa (Mobile Money)">M-Pesa</option>
                  <option value="Airtel Money">Airtel Money</option>
                  <option value="Cash">{t('Taslimu (Cash)', 'Cash')}</option>
                  <option value="Bank Transfer">{t('Benki', 'Bank Transfer')}</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePaySubmit}
                  className="btn-primary text-xs py-2 bg-emerald-600 hover:bg-emerald-700"
                >
                  <CheckCircle2 size={13} /> {t('Thibitisha', 'Confirm')}
                </button>
                <button
                  type="button"
                  onClick={() => setPayOpen(false)}
                  className="btn-secondary text-xs py-2"
                >
                  {t('Ghairi', 'Cancel')}
                </button>
              </div>
            </div>
          )}

          {/* Top Financial Statement Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl text-left sm:text-center">
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-slate-400 block leading-tight break-words">
                {t('Samaki Aliyouza', 'Gross Catch')}
              </span>
              <b className="font-mono text-slate-900 text-xs sm:text-sm tabular-nums block leading-tight break-words">
                {tzs(directStatement?.totalCatchValue || 0)}
              </b>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-amber-800 block leading-tight break-words">
                {t('Makato ya Deni', 'Deductions')}
              </span>
              <b className="font-mono text-amber-700 text-xs sm:text-sm tabular-nums block leading-tight break-words">
                -{tzs(directStatement?.totalCatchDeductions || 0)}
              </b>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-emerald-700 block leading-tight break-words">
                {t('Amelipwa Taslimu', 'Cash Paid')}
              </span>
              <b className="font-mono text-emerald-700 text-xs sm:text-sm tabular-nums block leading-tight break-words">
                {tzs(directSup ? totalPaidCash : kibaluaAdvanceTotal)}
              </b>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-red-700 block leading-tight break-words">
                {t('Deni Mafuta/Boti', 'Fuel/Maint Debt')}
              </span>
              <b className="font-mono text-red-600 text-xs sm:text-sm tabular-nums block leading-tight break-words">
                -{tzs(directStatement?.totalDebt || 0)}
              </b>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-blue-700 block leading-tight break-words">
                {t('Salio la Kibalua', 'Kibalua Due')}
              </span>
              <b className="font-mono text-blue-700 text-xs sm:text-sm tabular-nums block leading-tight break-words">
                {tzs(activeKibaluaDue)}
              </b>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-slate-700 block leading-tight break-words">
                {t('Salio Halisi', 'Net Balance')}
              </span>
              <b className={`font-mono text-xs sm:text-sm font-extrabold tabular-nums block leading-tight break-words ${netPersonalBalance >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                {tzs(netPersonalBalance)}
              </b>
            </div>
          </div>

          {/* Sub-tabs inside Fisherman Account */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-slate-200 pb-2">
            {[
              { id: 'overview', label: [t('Muhtasari & Boti', 'Profile & Vessel')] },
              { id: 'ledger', label: [`${t('Samaki & Malipo', 'Catch & Payments')} (${purchaseRows.length})`] },
              { id: 'fuel_maint', label: [`${t('Mafuta & Matengenezo', 'Fuel & Maint')} (${supFuelIssues.length + supWorkOrders.length})`] },
              { id: 'contracts', label: [`${t('Mikataba & Kibalua', 'Assignments & Kibalua')} (${personAssignments.length + personKibaluas.length})`] },
            ].map(tb => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setSection(tb.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${
                  section === tb.id
                    ? 'bg-[#052d56] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tb.label[0]}
              </button>
            ))}
          </div>

          {/* SECTION 1: Profile & Vessel */}
          {section === 'overview' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 m-0 flex items-center gap-1.5">
                    <UserCheck size={13} className="text-blue-600" /> {t('Taarifa Binafsi za Mvuvi', 'Fisherman Identity & Agreement')}
                  </h4>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">{t('Jina Kamili:', 'Full Name:')}</span>
                      <b className="text-slate-900">{personName}</b>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{t('Simu:', 'Phone:')}</span>
                      <span className="font-mono text-slate-800">{personPhone || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">NIDA / ID:</span>
                      <span className="font-mono text-slate-800">{personNida || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{t('Cheo / Mkataba:', 'Role / Agreement:')}</span>
                      <b className="text-blue-700">
                        {activeAssignment
                          ? `${activeAssignment.position} · ${activeAssignment.rateAgreement || activeAssignment.accountType}`
                          : personKibaluas[0]
                            ? `Kibalua · ${tzs(personKibaluas[0].dailyRate)}/siku`
                            : activeSup?.cat || '—'}
                      </b>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 m-0 flex items-center gap-1.5">
                    <Ship size={13} className="text-blue-600" /> {t('Boti Anayofanyia Kazi', 'Assigned Vessel')}
                  </h4>
                  {primaryBoat ? (
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">{t('Jina la Boti:', 'Vessel:')}</span>
                        <b className="text-slate-900">{primaryBoat.name} ({primaryBoat.code || primaryBoat.regNo})</b>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">{t('Mwalo:', 'Landing Site:')}</span>
                        <span className="text-slate-800">{primaryBoat.landingSite || '—'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">{t('Nahodha:', 'Captain:')}</span>
                        <span className="text-slate-800">{primaryBoat.captain || '—'}</span>
                      </div>
                      {onOpenBoat && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose()
                            onOpenBoat(primaryBoat.id, 'crew')
                          }}
                          className="mt-1 text-[11px] font-bold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
                        >
                          {t('Fungua Wahudumu Wote wa Boti Hii', 'Open All Crew on This Boat')} <ArrowRight size={12} />
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-slate-400 m-0">{t('Hajapangiwa boti ya kampuni.', 'Not linked to a company vessel.')}</p>
                  )}
                </div>
              </div>

              {/* Active Kibalua quick settle card right in Overview if present */}
              {personKibaluas.filter(k => k.status === 'Active').length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <b className="text-amber-950 flex items-center gap-1.5">
                      <Clock size={14} className="text-amber-600" />
                      {t('Mkataba wa Kibalua Hai', 'Active Kibalua Engagement')}
                    </b>
                    <b className="font-mono text-blue-800 tabular-nums">{tzs(activeKibaluaDue)}</b>
                  </div>
                  {personKibaluas.filter(k => k.status === 'Active').map(k => {
                    const gross = k.grossPayable || k.dailyRate * k.durationDays
                    const rem = k.remainingPayable ?? (gross - (k.advancePaid || 0))
                    return (
                      <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-amber-200/80">
                        <div>
                          <span className="font-mono font-bold text-slate-900">{k.no || 'KIB-' + k.id.slice(0, 6)}</span>
                          <span className="text-slate-600 ml-2">
                            {k.durationDays} {t('siku', 'days')} ({k.startDate} → {k.endDate}) · {t('Jumla:', 'Gross:')} {tzs(gross)} · Adv: -{tzs(k.advancePaid || 0)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSettleKib(k)
                            setKibSettleAmt(String(rem))
                          }}
                          className="btn-primary text-[11px] py-1 px-2.5 bg-emerald-600 hover:bg-emerald-700"
                        >
                          <CheckCircle2 size={12} /> {t('Kamilisha Malipo', 'Settle Kibalua')}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Inline Kibalua Settle Sub-form */}
              {settleKib && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex flex-col sm:flex-row sm:items-end gap-2">
                  <div className="flex-1">
                    <label className="text-[11px] font-bold text-blue-900 block mb-1">
                      {t('Malipo ya Mwisho ya Kibalua (TZS)', 'Final Kibalua Payout (TZS)')}
                    </label>
                    <input
                      type="number"
                      value={kibSettleAmt}
                      onChange={e => setKibSettleAmt(e.target.value)}
                      className="input-field font-mono font-bold text-xs"
                    />
                  </div>
                  <div className="w-full sm:w-40">
                    <label className="text-[11px] font-bold text-blue-900 block mb-1">
                      {t('Njia', 'Method')}
                    </label>
                    <select
                      value={kibSettleMethod}
                      onChange={e => setKibSettleMethod(e.target.value)}
                      className="input-field text-xs"
                    >
                      <option value="Cash">Cash</option>
                      <option value="M-Pesa (Mobile Money)">M-Pesa</option>
                      <option value="Airtel Money">Airtel Money</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={handleSettleKibSubmit} className="btn-primary text-xs py-2 bg-emerald-600 hover:bg-emerald-700">
                      {t('Lipa & Funga', 'Pay & Close')}
                    </button>
                    <button type="button" onClick={() => setSettleKib(null)} className="btn-secondary text-xs py-2">
                      {t('Ghairi', 'Cancel')}
                    </button>
                  </div>
                </div>
              )}

              {/* Vessel Ledger Summary when shared */}
              {isSharedBoatLedger && ledgerStatement && (
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                  <span className="text-[11px] font-bold uppercase text-slate-500 block">
                    {t(`Muhtasari wa Akaunti ya Boti (${fallbackSup.name})`, `Linked Vessel Account Summary (${fallbackSup.name})`)}
                  </span>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <span className="text-[10px] text-slate-500 block">{t('Samaki', 'Fish Value')}</span>
                      <b className="font-mono text-slate-900">{tzs(ledgerStatement.totalCatchValue)}</b>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">{t('Mafuta/Matengenezo', 'Fuel/Maint')}</span>
                      <b className="font-mono text-amber-700">{tzs(ledgerStatement.totalDebt)}</b>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">{t('Salio la Chombo', 'Vessel Net')}</span>
                      <b className="font-mono text-blue-900">{tzs(ledgerStatement.netBalance)}</b>
                    </div>
                  </div>
                </div>
              )}

              {personAdvances.length > 0 && (
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <h4 className="text-[11px] font-bold uppercase text-slate-500 m-0 mb-2">
                    {t('Mikopo / Posho za Safari', 'Advances & Loans')} ({personAdvances.length})
                  </h4>
                  <div className="space-y-1.5">
                    {personAdvances.map(adv => (
                      <div key={adv.id} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0">
                        <div>
                          <b className="text-slate-900">{adv.purpose || adv.reason || 'Advance'}</b>
                          <span className="text-slate-400 font-mono ml-2">{adv.date}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <b className="font-mono text-rose-600">{tzs(adv.balance ?? adv.amount)}</b>
                          <Badge variant={adv.status === 'Repaid' ? 'green' : 'amber'}>{adv.status}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: Catch Deliveries & Payments */}
          {section === 'ledger' && (
            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Scale size={13} className="text-blue-600" />
                    {t('Samaki Walioletwa', 'Fish Catch Delivered')} ({purchaseRows.length})
                  </span>
                  {isSharedBoatLedger && fallbackSup && (
                    <span className="text-[10px] font-normal text-amber-700">
                      {t(`Kupitia akaunti ya ${fallbackSup.name}`, `Via ${fallbackSup.name}'s account`)}
                    </span>
                  )}
                </h4>
                {/* Mobile Catch Cards */}
                <div className="md:hidden space-y-2">
                  {purchaseRows.map(r => {
                    const b = r.batch
                    return (
                      <div key={`mob-pr-${b.id}`} className="mobile-card flex flex-col gap-1.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <b className="font-mono text-blue-700 block">{b.pur || b.no}</b>
                            <span className="text-slate-700 font-semibold">{spLabel(b.sp)} · {f(b.kg)} kg</span>
                            <span className="font-mono text-[10px] text-slate-400 block">{b.date}</span>
                          </div>
                          <Badge variant={r.status === 'paid' ? 'green' : r.status === 'partial' ? 'amber' : 'red'}>
                            {r.status}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 bg-slate-50 rounded-lg p-2 border border-slate-100">
                          <div>
                            <span className="text-[10px] text-slate-500 block">{t('Halisi', 'Net')}</span>
                            <b className="font-mono text-slate-900 tabular-nums">{tzs(r.net)}</b>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 block">{t('Imelipwa', 'Paid')}</span>
                            <b className="font-mono text-emerald-700 tabular-nums">{tzs(r.paid)}</b>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-slate-500 block">{t('Salio', 'Bal')}</span>
                            <b className={`font-mono tabular-nums ${r.balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{tzs(r.balance)}</b>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  {purchaseRows.length === 0 && (
                    <div className="text-center py-4 text-slate-400">{t('Hakuna manunuzi ya samaki yaliyorekodiwa.', 'No fish deliveries recorded yet.')}</div>
                  )}
                </div>

                <div className="hidden md:block">
                  <DataTable
                    data={purchaseRows}
                    getRowId={r => r.batch.id}
                    showFilters={false}
                    compact
                    pageSize={5}
                    emptyText={t('Hakuna manunuzi ya samaki yaliyorekodiwa kwenye akaunti hii.', 'No fish deliveries recorded on this account yet.')}
                    columns={[
                      {
                        id: 'date',
                        header: t('Tarehe', 'Date'),
                        accessorFn: r => r.batch.date,
                        cell: ({ getValue }) => <span className="font-mono text-xs text-slate-600">{getValue()}</span>,
                      },
                      {
                        id: 'pur',
                        header: t('Mzigo', 'Batch'),
                        accessorFn: r => r.batch.pur || r.batch.no,
                        cell: ({ getValue }) => <TableCode>{getValue()}</TableCode>,
                      },
                      {
                        id: 'species',
                        header: t('Aina', 'Species'),
                        accessorFn: r => spLabel(r.batch.sp),
                      },
                      {
                        id: 'kg',
                        header: t('Uzito', 'Weight'),
                        meta: { align: 'right', nowrap: true },
                        accessorFn: r => r.batch.kg,
                        cell: ({ getValue }) => <span className="font-mono tabular-nums">{f(getValue())} kg</span>,
                      },
                      {
                        id: 'gross',
                        header: t('Jumla', 'Gross'),
                        meta: { align: 'right', nowrap: true },
                        accessorFn: r => tot(r.batch),
                        cell: ({ getValue }) => <span className="font-mono tabular-nums">{tzs(getValue())}</span>,
                      },
                      {
                        id: 'ded',
                        header: t('Makato', 'Ded'),
                        meta: { align: 'right', nowrap: true },
                        accessorFn: r => batchDeduction(s, r.batch),
                        cell: ({ getValue }) => <span className="font-mono text-amber-700 tabular-nums">-{tzs(getValue())}</span>,
                      },
                      {
                        id: 'net',
                        header: t('Halisi', 'Net'),
                        meta: { align: 'right', nowrap: true },
                        accessorKey: 'net',
                        cell: ({ row }) => <span className="font-mono font-semibold tabular-nums">{tzs(row.original.net)}</span>,
                      },
                      {
                        id: 'paid',
                        header: t('Imelipwa', 'Paid'),
                        meta: { align: 'right', nowrap: true },
                        accessorKey: 'paid',
                        cell: ({ row }) => <span className="font-mono text-emerald-700 tabular-nums">{tzs(row.original.paid)}</span>,
                      },
                      {
                        id: 'balance',
                        header: t('Salio', 'Balance'),
                        meta: { align: 'right', nowrap: true },
                        accessorKey: 'balance',
                        cell: ({ row }) => (
                          <span className={`font-mono font-bold tabular-nums ${row.original.balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {tzs(row.original.balance)}
                          </span>
                        ),
                      },
                      {
                        id: 'status',
                        header: t('Hali', 'Status'),
                        accessorKey: 'status',
                        cell: ({ row }) => (
                          <Badge variant={row.original.status === 'paid' ? 'green' : row.original.status === 'partial' ? 'amber' : 'red'}>
                            {row.original.status}
                          </Badge>
                        ),
                      },
                    ]}
                  />
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <DollarSign size={13} className="text-emerald-600" />
                    {t('Malipo ya Taslimu & Simu', 'Cash & Mobile Money Payments')} ({supPayments.length})
                  </span>
                  <span className="text-emerald-700 font-mono font-bold tabular-nums">{tzs(totalPaidCash)}</span>
                </h4>

                {/* Mobile Payments Cards */}
                <div className="md:hidden space-y-2">
                  {supPayments.map(p => (
                    <div key={`mob-pay-${p.id}`} className="mobile-card flex items-center justify-between gap-2 text-xs">
                      <div>
                        <b className="font-mono text-blue-700 block">{p.no || p.id.slice(0, 8)}</b>
                        <span className="text-slate-600">{p.m} · <span className="font-mono text-slate-400">{p.date}</span></span>
                      </div>
                      <b className="font-mono font-bold text-emerald-700 tabular-nums shrink-0">{tzs(p.amt)}</b>
                    </div>
                  ))}
                  {supPayments.length === 0 && (
                    <div className="text-center py-3 text-slate-400">{t('Hakuna malipo bado.', 'No payments recorded yet.')}</div>
                  )}
                </div>

                <div className="hidden md:block">
                  <DataTable
                    data={supPayments}
                    getRowId={r => r.id}
                    showFilters={false}
                    compact
                    pageSize={5}
                    emptyText={t('Hakuna malipo bado.', 'No payments recorded yet.')}
                    columns={[
                      {
                        id: 'ref',
                        header: t('Risiti', 'Ref'),
                        accessorFn: p => p.no || p.id.slice(0, 8),
                        cell: ({ getValue }) => <TableCode>{getValue()}</TableCode>,
                      },
                      {
                        id: 'date',
                        header: t('Tarehe', 'Date'),
                        accessorKey: 'date',
                        cell: ({ row }) => <span className="font-mono text-xs text-slate-600">{row.original.date}</span>,
                      },
                      {
                        id: 'method',
                        header: t('Njia', 'Method'),
                        accessorKey: 'm',
                      },
                      {
                        id: 'amt',
                        header: t('Kiasi', 'Amount'),
                        meta: { align: 'right', nowrap: true },
                        accessorKey: 'amt',
                        cell: ({ row }) => <span className="font-mono font-bold text-emerald-700 tabular-nums">{tzs(row.original.amt)}</span>,
                      },
                    ]}
                  />
                </div>
              </div>

              {supSettlements.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    {t('Makato ya Samaki & Malipo', 'Catch Settlements')} ({supSettlements.length})
                  </h4>

                  {/* Mobile Settlements Cards */}
                  <div className="md:hidden space-y-2">
                    {supSettlements.map(st => (
                      <div key={`mob-st-${st.id}`} className="mobile-card flex items-center justify-between gap-2 text-xs">
                        <div>
                          <b className="font-mono text-slate-900 block">{st.no}</b>
                          <span className="font-mono text-[10.5px] text-slate-500">
                            {st.date} · {t('Mafuta:', 'Fuel:')} -{tzs(st.fuelDeducted || 0)}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[10px] text-slate-400 block">{t('Halisi', 'Net Paid')}</span>
                          <b className="font-mono font-bold text-emerald-700 tabular-nums">{tzs(st.paidNow ?? st.netPayable)}</b>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block">
                    <DataTable
                      data={supSettlements}
                      getRowId={r => r.id}
                      showFilters={false}
                      compact
                      pageSize={5}
                      columns={[
                        {
                          id: 'no',
                          header: t('Namba', 'Ref'),
                          accessorKey: 'no',
                          cell: ({ row }) => <TableCode>{row.original.no}</TableCode>,
                        },
                        {
                          id: 'date',
                          header: t('Tarehe', 'Date'),
                          accessorKey: 'date',
                          cell: ({ row }) => <span className="font-mono text-xs text-slate-600">{row.original.date}</span>,
                        },
                        {
                          id: 'fishTotal',
                          header: t('Samaki', 'Fish'),
                          meta: { align: 'right', nowrap: true },
                          accessorKey: 'fishTotal',
                          cell: ({ row }) => <span className="font-mono tabular-nums">{tzs(row.original.fishTotal)}</span>,
                        },
                        {
                          id: 'fuelDeducted',
                          header: t('Mafuta', 'Fuel Ded'),
                          meta: { align: 'right', nowrap: true },
                          accessorFn: st => st.fuelDeducted || 0,
                          cell: ({ getValue }) => <span className="font-mono text-rose-600 tabular-nums">-{tzs(getValue())}</span>,
                        },
                        {
                          id: 'netPaid',
                          header: t('Halisi', 'Net Paid'),
                          meta: { align: 'right', nowrap: true },
                          accessorFn: st => st.paidNow ?? st.netPayable,
                          cell: ({ getValue }) => <span className="font-mono font-bold text-emerald-700 tabular-nums">{tzs(getValue())}</span>,
                        },
                      ]}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: Fuel & Maintenance */}
          {section === 'fuel_maint' && (
            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <FuelIcon size={13} className="text-amber-600" />
                    {t('Mafuta Yaliyotolewa', 'Fuel Issues')} ({supFuelIssues.length})
                  </span>
                  <span className="text-rose-600 font-mono font-bold tabular-nums">
                    {t('Deni:', 'Debt:')} {tzs(ledgerStatement?.fuelDebt || 0)}
                  </span>
                </h4>

                {/* Mobile Fuel Issue Cards */}
                <div className="md:hidden space-y-2">
                  {supFuelIssues.map(fl => (
                    <div key={`mob-fl-${fl.id}`} className="mobile-card flex items-center justify-between gap-2 text-xs">
                      <div>
                        <b className="font-mono text-blue-700 block">{fl.no} · {fl.litres}L</b>
                        <span className="font-mono text-[10.5px] text-slate-500">{fl.date} · {fl.boatReg || '—'}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono text-slate-700 block tabular-nums">{tzs(fl.total)}</span>
                        <b className="font-mono text-rose-600 tabular-nums">{t('Deni:', 'Due:')} {tzs(fl.balance)}</b>
                      </div>
                    </div>
                  ))}
                  {supFuelIssues.length === 0 && (
                    <div className="text-center py-3 text-slate-400">{t('Hakuna mafuta yaliyorekodiwa.', 'No fuel issues logged.')}</div>
                  )}
                </div>

                <div className="hidden md:block">
                  <DataTable
                    data={supFuelIssues}
                    getRowId={r => r.id}
                    showFilters={false}
                    compact
                    pageSize={5}
                    emptyText={t('Hakuna mafuta yaliyorekodiwa.', 'No fuel issues logged.')}
                    columns={[
                      {
                        id: 'no',
                        header: t('Risiti', 'Voucher'),
                        accessorKey: 'no',
                        cell: ({ row }) => <TableCode>{row.original.no}</TableCode>,
                      },
                      {
                        id: 'date',
                        header: t('Tarehe', 'Date'),
                        accessorKey: 'date',
                        cell: ({ row }) => <span className="font-mono text-xs text-slate-600">{row.original.date}</span>,
                      },
                      {
                        id: 'boatReg',
                        header: t('Boti', 'Boat'),
                        accessorFn: fl => fl.boatReg || '—',
                        cell: ({ getValue }) => <span className="font-mono text-xs">{getValue()}</span>,
                      },
                      {
                        id: 'litres',
                        header: t('Lita', 'Litres'),
                        meta: { align: 'right', nowrap: true },
                        accessorKey: 'litres',
                        cell: ({ row }) => <span className="font-mono tabular-nums">{row.original.litres}L</span>,
                      },
                      {
                        id: 'total',
                        header: t('Jumla', 'Total'),
                        meta: { align: 'right', nowrap: true },
                        accessorKey: 'total',
                        cell: ({ row }) => <span className="font-mono tabular-nums">{tzs(row.original.total)}</span>,
                      },
                      {
                        id: 'balance',
                        header: t('Salio la Deni', 'Unpaid'),
                        meta: { align: 'right', nowrap: true },
                        accessorKey: 'balance',
                        cell: ({ row }) => <span className="font-mono text-rose-600 font-bold tabular-nums">{tzs(row.original.balance)}</span>,
                      },
                    ]}
                  />
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Wrench size={13} className="text-slate-600" />
                    {t('Matengenezo ya Boti', 'Vessel Maintenance')} ({supWorkOrders.length})
                  </span>
                  <span className="text-amber-700 font-mono font-bold tabular-nums">
                    {t('Deni:', 'Recoverable:')} {tzs(ledgerStatement?.maintDebt || 0)}
                  </span>
                </h4>

                {/* Mobile Maintenance Cards */}
                <div className="md:hidden space-y-2">
                  {supWorkOrders.map(m => (
                    <div key={`mob-wo-${m.id}`} className="mobile-card flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <b className="font-mono text-blue-700 block">{m.no} · {m.date}</b>
                        <span className="text-slate-800 font-semibold block leading-snug break-words">{m.title}</span>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <b className="font-mono text-slate-900 block tabular-nums">{tzs(m.totalCost)}</b>
                        <Badge variant={m.status === 'Completed' ? 'green' : 'amber'}>{m.status}</Badge>
                      </div>
                    </div>
                  ))}
                  {supWorkOrders.length === 0 && (
                    <div className="text-center py-3 text-slate-400">{t('Hakuna matengenezo.', 'No maintenance orders.')}</div>
                  )}
                </div>

                <div className="hidden md:block">
                  <DataTable
                    data={supWorkOrders}
                    getRowId={r => r.id}
                    showFilters={false}
                    compact
                    pageSize={5}
                    emptyText={t('Hakuna matengenezo.', 'No maintenance orders.')}
                    columns={[
                      {
                        id: 'no',
                        header: t('Oda', 'WO #'),
                        accessorKey: 'no',
                        cell: ({ row }) => <TableCode>{row.original.no}</TableCode>,
                      },
                      {
                        id: 'date',
                        header: t('Tarehe', 'Date'),
                        accessorKey: 'date',
                        cell: ({ row }) => <span className="font-mono text-xs text-slate-600">{row.original.date}</span>,
                      },
                      {
                        id: 'title',
                        header: t('Kazi', 'Title'),
                        accessorKey: 'title',
                      },
                      {
                        id: 'totalCost',
                        header: t('Gharama', 'Cost'),
                        meta: { align: 'right', nowrap: true },
                        accessorKey: 'totalCost',
                        cell: ({ row }) => <span className="font-mono tabular-nums">{tzs(row.original.totalCost)}</span>,
                      },
                      {
                        id: 'status',
                        header: t('Hali', 'Status'),
                        accessorKey: 'status',
                        cell: ({ row }) => <Badge variant={row.original.status === 'Completed' ? 'green' : 'amber'}>{row.original.status}</Badge>,
                      },
                    ]}
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: Assignments & Kibalua */}
          {section === 'contracts' && (
            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Anchor size={13} className="text-blue-600" />
                  {t('Historia ya Upangaji wa Boti', 'Boat Crew Assignments')} ({personAssignments.length})
                </h4>
                <div className="space-y-2">
                  {personAssignments.map(asg => (
                    <div key={asg.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <b className="text-slate-900">{asg.boatName}</b>
                          <span className="font-mono text-[10px] text-slate-500">{asg.boatReg}</span>
                          <Badge variant={asg.status === 'Active' ? 'green' : 'neutral'}>{asg.status}</Badge>
                        </div>
                        <span className="text-[11px] text-slate-600 block mt-0.5">
                          {asg.position} · {asg.accountType} · {asg.rateAgreement || 'Standard'} · {asg.startDate} → {asg.endDate || t('Sasa', 'Present')}
                        </span>
                      </div>
                      {asg.status === 'Active' && (
                        <button
                          type="button"
                          onClick={() => {
                            setExitAssignment(asg)
                            setExitForm({
                              lastWorkingDate: today(),
                              reason: 'Resigned / End of Contract',
                              outstandingAdvances: '0',
                              unreturnedGear: 'None',
                              notes: '',
                            })
                          }}
                          className="btn-secondary text-[11px] py-1 px-2.5 text-rose-700 border-rose-200 hover:bg-rose-50"
                        >
                          <LogOut size={12} /> {t('Funga Mkataba / Ondoka', 'End Assignment')}
                        </button>
                      )}
                    </div>
                  ))}
                  {personAssignments.length === 0 && (
                    <p className="text-slate-400 text-center py-3 m-0">
                      {t('Hakuna historia ya upangaji wa boti.', 'No crew assignments recorded.')}
                    </p>
                  )}
                </div>

                {exitAssignment && (
                  <div className="mt-2 p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                    <b className="text-rose-900 block">
                      {t('Funga Kazi Kwenye Boti:', 'Process Exit From Boat:')} {exitAssignment.boatName}
                    </b>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <Field label={t('Tarehe ya Mwisho', 'Last Date')}>
                        <input
                          type="date"
                          value={exitForm.lastWorkingDate}
                          onChange={e => setExitForm({ ...exitForm, lastWorkingDate: e.target.value })}
                          className="input-field text-xs"
                        />
                      </Field>
                      <Field label={t('Sababu', 'Reason')}>
                        <input
                          type="text"
                          value={exitForm.reason}
                          onChange={e => setExitForm({ ...exitForm, reason: e.target.value })}
                          className="input-field text-xs"
                        />
                      </Field>
                      <Field label={t('Deni / Advance', 'Outstanding Advance')}>
                        <input
                          type="number"
                          value={exitForm.outstandingAdvances}
                          onChange={e => setExitForm({ ...exitForm, outstandingAdvances: e.target.value })}
                          className="input-field font-mono text-xs"
                        />
                      </Field>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={handleExitSubmit} className="btn-primary text-xs py-1.5 bg-rose-600 hover:bg-rose-700">
                        {t('Thibitisha Kufunga Kazi', 'Confirm Exit')}
                      </button>
                      <button type="button" onClick={() => setExitAssignment(null)} className="btn-secondary text-xs py-1.5">
                        {t('Ghairi', 'Cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Clock size={13} className="text-amber-600" />
                    {t('Mikataba ya Kibalua', 'Kibalua Engagements')} ({personKibaluas.length})
                  </span>
                  <span className="font-mono text-slate-500">
                    {t('Jumla:', 'Gross:')} {tzs(kibaluaGrossTotal)}
                  </span>
                </h4>
                <div className="space-y-2">
                  {personKibaluas.map(k => {
                    const gross = k.grossPayable || k.dailyRate * k.durationDays
                    const rem = k.remainingPayable ?? (gross - (k.advancePaid || 0))
                    return (
                      <div key={k.id} className="p-3 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <b className="font-mono text-slate-900">{k.no || 'KIB-' + k.id.slice(0, 6)}</b>
                            <span className="text-slate-700 font-semibold">{k.boatName}</span>
                            <Badge variant={k.status === 'Active' ? 'amber' : 'green'}>{k.status}</Badge>
                          </div>
                          <span className="text-[11px] text-slate-600 block mt-0.5">
                            {k.durationDays} {t('siku', 'days')} ({k.startDate} → {k.endDate}) · {tzs(k.dailyRate)}/siku · Adv: -{tzs(k.advancePaid || 0)}
                          </span>
                        </div>
                        <div className="text-right">
                          <b className="font-mono text-blue-800 block tabular-nums">{tzs(rem)}</b>
                          {k.status === 'Active' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSettleKib(k)
                                setKibSettleAmt(String(rem))
                                setSection('overview')
                              }}
                              className="text-[11px] font-bold text-emerald-700 hover:underline mt-0.5"
                            >
                              {t('Lipa & Funga →', 'Settle →')}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  {personKibaluas.length === 0 && (
                    <p className="text-slate-400 text-center py-3 m-0">
                      {t('Hakuna mikataba ya kibalua.', 'No kibalua contracts recorded.')}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <FuelIssueModal
        open={fuelModalOpen}
        onClose={() => setFuelModalOpen(false)}
        defaultBoatId={primaryBoat?.id || ''}
        defaultSupId={ledgerSup?.id || primaryBoat?.captainId || primaryBoat?.ownerId || ''}
      />
    </>
  )
}
