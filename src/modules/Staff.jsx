import React, { useState, useEffect, useMemo } from 'react'
import {
  Users,
  UserPlus,
  DollarSign,
  CreditCard,
  CheckCircle2,
  Search,
  Shield,
  Printer,
  Edit3,
  Building2,
  Wallet,
  Send,
  Ship,
  Anchor,
  KeyRound
} from 'lucide-react'
import { useS, ROLES, isVesselUser } from '../store'
import { Modal, Field, Badge, DetailModal, tzs } from '../ui'
import DataTable, { TableCode, TableStack, TableViewBtn } from '../components/DataTable'

const MOD_LABELS = {
  home: ['Nyumbani', 'Home'],
  bi: ['BI & Faida', 'BI & P&L'],
  hq: ['Makao Makuu', 'HQ Analytics'],
  fleet: ['Boti & Ramani', 'Boats & Fleet Map'],
  safety: ['Usalama & Dharura', 'Safety Control Room'],
  captain: ['Skrini ya Nahodha / Boti', 'Captain / Fisherman Vessel App'],
  crew: ['Wavuvi & Wahudumu', 'Crew & Fishermen'],
  buy: ['Manunuzi', 'Purchases'],
  fuel: ['Mafuta', 'Fuel & Credit'],
  maintenance: ['Matengenezo', 'Maintenance'],
  gear: ['Vifaa vya Uvuvi', 'Fishing Gear'],
  catering: ['Chakula & Mahitaji', 'Crew Catering'],
  investment: ['Uwekezaji wa Boti', 'Vessel Investments'],
  advances: ['Mikopo ya Wavuvi', 'Crew Advances'],
  settlement: ['Makato & Malipo', 'Settlements'],
  stock: ['Stoo', 'Stock'],
  sales: ['Mauzo', 'Sales'],
  quality: ['Ubora', 'Quality'],
  suppliers: ['Vyanzo & Wavuvi', 'Fishermen / Sources'],
  payments: ['Malipo', 'Payments'],
  transport: ['Usafiri', 'Transport'],
  expenses: ['Matumizi', 'Expenses'],
  compliance: ['Vibali', 'Licences'],
  reports: ['Ripoti', 'Reports'],
  audit: ['Ukaguzi', 'Audit Log'],
  staff: ['Wafanyakazi', 'Staff & Roles'],
}

const accessList = r => (ROLES[r] ? ROLES[r] : Object.keys(MOD_LABELS))

const slugify = v =>
  String(v || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')

export default function Staff() {
  const { s, a, T, t } = useS()
  const me = s.staff.find(x => x.id === s.me)
  const owner = me?.role === 'Owner'
  const canManage = owner || me?.role === 'General Manager' || me?.role === 'Accountant'

  const boats = s?.boats || []
  const [tab, setTab] = useState('staff') // 'staff' | 'payroll' | 'roles'
  const [search, setSearch] = useState('')
  const [payFilter, setPayFilter] = useState('All')

  // Add / Edit Employee & Vessel Account Modal
  const [empModal, setEmpModal] = useState(null)
  const [savingEmp, setSavingEmp] = useState(false)
  const [saveErr, setSaveErr] = useState('')

  // Pay Single Employee Modal
  const [payModal, setPayModal] = useState(false)
  const currentMonth = new Date().toISOString().slice(0, 7)
  const [payForm, setPayForm] = useState({
    staffId: s.staff[0]?.id || '',
    type: 'Mshahara',
    month: currentMonth,
    gross: String(s.staff[0]?.salary || 950000),
    deduction: '0',
    method: 'M-Pesa',
    note: '',
  })

  // Batch Monthly Payroll Modal
  const [batchModal, setBatchModal] = useState(false)
  const [batchMonth, setBatchMonth] = useState(currentMonth)
  const [batchMethod, setBatchMethod] = useState('Benki (CRDB / NMB)')

  // Payslip Receipt Modal & Detail Modal
  const [payslip, setPayslip] = useState(null)
  const [viewEmp, setViewEmp] = useState(null)

  const assignable = useMemo(
    () => Object.keys(ROLES).filter(r => owner || (r !== 'Owner' && r !== 'General Manager')),
    [owner]
  )

  // Unified Fisherman / Captain / Crew Directory so admin can link any boat member directly to a login account
  const memberDirectory = useMemo(() => {
    const items = []
    const seen = new Set()

    const pushItem = entry => {
      const key = `${(entry.name || '').trim().toLowerCase()}|${entry.boatId || ''}`
      if (!entry.name || seen.has(key)) return
      seen.add(key)
      items.push(entry)
    }

    ;(s?.boatCrewAssignments || []).forEach(asg => {
      const b = boats.find(x => x.id === asg.boatId)
      const isCapt = (asg.position || '').toLowerCase().includes('captain') || (asg.position || '').toLowerCase().includes('nahodha')
      pushItem({
        id: `crew:${asg.id}`,
        name: asg.fishermanName,
        phone: asg.phone || '',
        position: asg.position || 'Crew',
        boatId: asg.boatId || b?.id || '',
        boatCode: b?.code || asg.boatReg || '',
        boatName: b?.name || asg.boatName || '',
        fishermanId: asg.supId || asg.id,
        supId: asg.supId || '',
        defaultRole: isCapt ? 'Vessel Captain' : 'Fisherman / Crew',
        defaultSalary: isCapt ? '650000' : '420000',
        sourceLabel: `${asg.position || 'Crew'} · ${b?.code || asg.boatName || 'Boat'}`,
      })
    })

    ;(s?.kibaluaEngagements || []).forEach(k => {
      const b = boats.find(x => x.id === k.boatId)
      pushItem({
        id: `kib:${k.id}`,
        name: k.fishermanName,
        phone: k.phone || '',
        position: 'Kibalua',
        boatId: k.boatId || b?.id || '',
        boatCode: b?.code || '',
        boatName: b?.name || k.boatName || '',
        fishermanId: k.id,
        supId: '',
        defaultRole: 'Fisherman / Crew',
        defaultSalary: String((+k.dailyRate || 18000) * 24),
        sourceLabel: `Kibalua · ${b?.code || k.boatName || 'Boat'}`,
      })
    })

    boats.forEach(b => {
      if (!b.captain) return
      pushItem({
        id: `boatcapt:${b.id}`,
        name: b.captain,
        phone: b.captainPhone || '',
        position: 'Captain',
        boatId: b.id,
        boatCode: b.code || b.regNo || '',
        boatName: b.name,
        fishermanId: b.captainId || '',
        supId: b.captainId || b.ownerId || '',
        defaultRole: 'Vessel Captain',
        defaultSalary: '650000',
        sourceLabel: `Captain · ${b.code || b.regNo} (${b.name})`,
      })
    })

    ;(s?.suppliers || []).forEach(sup => {
      const linkedBoat = boats.find(b => b.captainId === sup.id || b.ownerId === sup.id)
      pushItem({
        id: `sup:${sup.id}`,
        name: sup.name,
        phone: sup.phone || '',
        position: sup.cat || 'Fisherman',
        boatId: linkedBoat?.id || '',
        boatCode: linkedBoat?.code || '',
        boatName: linkedBoat?.name || '',
        fishermanId: sup.id,
        supId: sup.id,
        defaultRole: linkedBoat?.captainId === sup.id ? 'Vessel Captain' : 'Fisherman / Crew',
        defaultSalary: '450000',
        sourceLabel: `${sup.cat || 'Fisherman'}${linkedBoat ? ` · ${linkedBoat.code}` : ''}`,
      })
    })

    return items
  }, [s?.boatCrewAssignments, s?.kibaluaEngagements, s?.suppliers, boats])

  const makeSuggestedUsername = (name, boatCode) => {
    const base = slugify(name).split('.').slice(0, 2).join('.') || slugify(boatCode) || 'mvuvi'
    const taken = new Set((s?.staff || []).map(u => (u.username || '').toLowerCase()))
    if (!taken.has(base)) return base
    const withBoat = boatCode ? `${base}.${slugify(boatCode).replace(/\./g, '')}` : `${base}2`
    if (!taken.has(withBoat)) return withBoat
    let n = 2
    while (taken.has(`${base}${n}`)) n++
    return `${base}${n}`
  }

  const openNewAccountModal = (prefill = null) => {
    const boat = prefill?.assignedBoatId ? boats.find(b => b.id === prefill.assignedBoatId) : null
    const defaultRole =
      (prefill?.role && assignable.includes(prefill.role) && prefill.role) ||
      assignable.find(r => r === 'Purchasing Officer') ||
      assignable[0]
    setSaveErr('')
    setEmpModal({
      name: prefill?.name || '',
      phone: prefill?.phone || '',
      username: prefill?.name ? makeSuggestedUsername(prefill.name, boat?.code) : '',
      role: defaultRole,
      salary: prefill?.salary || (defaultRole === 'Vessel Captain' ? '650000' : defaultRole === 'Fisherman / Crew' ? '420000' : '950000'),
      pin: '',
      active: true,
      branch: 'all',
      assignedBoatId: prefill?.assignedBoatId || '',
      fishermanId: prefill?.fishermanId || '',
      supId: prefill?.supId || '',
      memberPosition: prefill?.memberPosition || '',
      memberKey: '',
    })
  }

  // Consume prefill from FishermanAccountModal / Crew / Fleet
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('ft_new_staff_prefill')
      if (raw) {
        sessionStorage.removeItem('ft_new_staff_prefill')
        const parsed = JSON.parse(raw)
        if (parsed) openNewAccountModal(parsed)
      }
    } catch {}

    const onQuickAdd = e => {
      if (e.detail?.tab === 'staff') {
        openNewAccountModal()
      }
    }
    const onCreateFromFisherman = e => {
      try { sessionStorage.removeItem('ft_new_staff_prefill') } catch {}
      if (e.detail) openNewAccountModal(e.detail)
    }
    window.addEventListener('aquacatch:quick-add', onQuickAdd)
    window.addEventListener('aquacatch:create-staff-account', onCreateFromFisherman)
    return () => {
      window.removeEventListener('aquacatch:quick-add', onQuickAdd)
      window.removeEventListener('aquacatch:create-staff-account', onCreateFromFisherman)
    }
  }, [assignable, boats.length])

  const canEdit = u => owner || (u.role !== 'Owner' && u.role !== 'General Manager')
  const isNew = empModal && !empModal.id
  const ownersCount = s.staff.filter(x => x.role === 'Owner' && x.active !== false).length
  const empIsVesselRole = empModal ? (empModal.role === 'Vessel Captain' || empModal.role === 'Fisherman / Crew') : false

  let empErr = ''
  if (empModal) {
    if (!empModal.name.trim()) {
      empErr = t('Ingiza jina kamili la mfanyakazi au mvuvi.', 'Enter the full name.')
    } else if (isNew && !/^[a-z0-9._]{3,}$/.test(empModal.username)) {
      empErr = t('Jina la kuingia: herufi ndogo au namba 3+.', 'Username: 3+ lowercase letters or numbers.')
    } else if (isNew && s.staff.some(x => (x.username || '').toLowerCase() === empModal.username.toLowerCase())) {
      empErr = t('Jina hilo la kuingia tayari linatumika.', 'That username is already used.')
    } else if (empIsVesselRole && !empModal.assignedBoatId) {
      empErr = t('Chagua boti/mtumbwi anayofanyia kazi mvuvi au nahodha huyu.', 'Select the assigned boat for this captain or fisherman.')
    } else if ((isNew || empModal.pin) && !/^[^\s]{4,24}$/.test(empModal.pin)) {
      empErr = t('PIN au nywila lazima iwe herufi/namba 4 hadi 24 (bila nafasi).', 'PIN / Password must be 4 to 24 characters (no spaces).')
    } else if (empModal.id === me?.id && !empModal.active) {
      empErr = t('Huwezi kuzima akaunti yako mwenyewe.', 'You cannot disable your own account.')
    } else if (
      empModal.was === 'Owner' &&
      (empModal.role !== 'Owner' || !empModal.active) &&
      ownersCount <= 1
    ) {
      empErr = t('Lazima awepo Mmiliki angalau mmoja aliye hai.', 'There must be at least one active Owner.')
    }
  }

  const handleSelectDirectoryMember = key => {
    const picked = memberDirectory.find(m => m.id === key)
    if (!picked) {
      setEmpModal(prev => ({ ...prev, memberKey: '' }))
      return
    }
    const nextRole = assignable.includes(picked.defaultRole) ? picked.defaultRole : empModal.role
    setEmpModal(prev => ({
      ...prev,
      memberKey: key,
      name: picked.name,
      phone: picked.phone || prev.phone,
      username: isNew ? makeSuggestedUsername(picked.name, picked.boatCode) : prev.username,
      role: nextRole,
      assignedBoatId: picked.boatId || prev.assignedBoatId,
      fishermanId: picked.fishermanId || '',
      supId: picked.supId || '',
      memberPosition: picked.position || '',
      salary: picked.defaultSalary || prev.salary,
    }))
  }

  const saveEmployee = async () => {
    if (empErr || savingEmp) return
    setSavingEmp(true)
    setSaveErr('')
    try {
      const { id, was, username, memberKey, ...rest } = empModal
      const boat = boats.find(b => b.id === rest.assignedBoatId)
      const payload = {
        ...rest,
        name: rest.name.trim(),
        phone: rest.phone?.trim() || '',
        assignedBoatId: boat?.id || '',
        assignedBoatCode: boat?.code || boat?.regNo || '',
        assignedBoatName: boat?.name || '',
        salary: +rest.salary || 0,
      }
      if (id) {
        await a.updStaff(id, { ...payload, pin: empModal.pin || undefined })
      } else {
        await a.addStaff({ ...payload, username: username.trim().toLowerCase() })
      }
      setEmpModal(null)
    } catch (e) {
      setSaveErr(e?.message || t('Imeshindwa kuhifadhi akaunti. Jaribu tena.', 'Could not save account. Please try again.'))
    } finally {
      setSavingEmp(false)
    }
  }

  const activeStaff = s.staff.filter(u => u.active !== false)
  const vesselAccountsCount = s.staff.filter(u => isVesselUser(u) || u.assignedBoatId).length
  const monthlyBudget = activeStaff.reduce((sum, u) => sum + (+u.salary || 0), 0)
  const payments = s.staffPayments || []
  const paidThisMonth = payments
    .filter(p => p.month === currentMonth)
    .reduce((sum, p) => sum + (+p.net || 0), 0)
  const pendingPayroll = Math.max(0, monthlyBudget - paidThisMonth)

  const filteredStaff = s.staff.filter(u => {
    const q = search.toLowerCase()
    const boatLabel = `${u.assignedBoatCode || ''} ${u.assignedBoatName || ''}`.toLowerCase()
    return (
      !q ||
      (u.name || '').toLowerCase().includes(q) ||
      (u.role || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.phone || '').toLowerCase().includes(q) ||
      boatLabel.includes(q)
    )
  })

  const filteredPayments = payments.filter(p => {
    const q = search.toLowerCase()
    const matchType = payFilter === 'All' || p.type === payFilter
    const matchQ =
      !q ||
      (p.staffName || '').toLowerCase().includes(q) ||
      (p.no || '').toLowerCase().includes(q) ||
      (p.method || '').toLowerCase().includes(q)
    return matchType && matchQ
  })

  const openPayForEmployee = u => {
    setPayForm({
      staffId: u.id,
      type: 'Mshahara',
      month: currentMonth,
      gross: String(u.salary || 950000),
      deduction: '0',
      method: 'M-Pesa',
      note: '',
    })
    setPayModal(true)
  }

  const handlePayEmployeeChange = staffId => {
    const emp = s.staff.find(x => x.id === staffId)
    setPayForm(prev => ({
      ...prev,
      staffId,
      gross: prev.type === 'Mshahara' ? String(emp?.salary || 950000) : prev.gross,
    }))
  }

  const submitPayEmployee = () => {
    const emp = s.staff.find(x => x.id === payForm.staffId)
    if (!emp || !(+payForm.gross > 0)) return
    a.payStaff({
      staffId: emp.id,
      staffName: emp.name,
      role: emp.role,
      type: payForm.type,
      month: payForm.month,
      gross: +payForm.gross,
      deduction: +payForm.deduction || 0,
      method: payForm.method,
      note: payForm.note,
    })
    setPayModal(false)
    setTab('payroll')
  }

  const submitBatchPayroll = () => {
    if (activeStaff.length === 0) return
    a.runPayroll({
      month: batchMonth,
      method: batchMethod,
      items: activeStaff,
    })
    setBatchModal(false)
    setTab('payroll')
  }

  const netPayPreview = Math.max(0, (+payForm.gross || 0) - (+payForm.deduction || 0))

  return (
    <div className="page-body">
      {/* Page Header — Balanced for both Mobile & Desktop */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 m-0 leading-snug">
            {t('Wafanyakazi, Manahodha & Akaunti za Boti', 'Staff, Boat Captains & Crew Accounts')}
          </h2>
          <p className="text-xs text-slate-500 m-0 mt-0.5 leading-relaxed">
            {t(
              'Sajili akaunti za kuingia za wafanyakazi, manahodha au wavuvi wa boti maalum ili kuwafuatilia ziwani na kulipa mishahara.',
              'Create logins for shore staff, boat captains, or fishermen linked to a specific vessel for live GPS tracking & payroll.'
            )}
          </p>
        </div>

        {/* Mobile Balanced Action Cluster */}
        <div className="md:hidden flex flex-col gap-2">
          <button
            type="button"
            onClick={() => openNewAccountModal()}
            className="btn-primary w-full justify-center text-xs min-h-[44px]"
          >
            <UserPlus size={15} /> {t('Sajili Akaunti (Mfanyakazi / Nahodha)', 'Create Staff / Captain Login')}
          </button>
          {canManage && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBatchModal(true)}
                className="btn-secondary w-full justify-center text-xs min-h-[42px]"
              >
                <Send size={14} /> {t('Lipa Wote', 'Run Payroll')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const first = s.staff[0]
                  setPayForm({
                    staffId: first?.id || '',
                    type: 'Mshahara',
                    month: currentMonth,
                    gross: String(first?.salary || 950000),
                    deduction: '0',
                    method: 'M-Pesa',
                    note: '',
                  })
                  setPayModal(true)
                }}
                className="btn-primary w-full justify-center text-xs min-h-[42px] bg-emerald-600 hover:bg-emerald-700"
              >
                <DollarSign size={14} /> {t('Lipa Mfanyakazi', 'Pay Staff')}
              </button>
            </div>
          )}
        </div>

        {/* Desktop Action Bar */}
        <div className="hidden md:flex flex-wrap items-center gap-2 shrink-0">
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setBatchModal(true)}
                className="btn-secondary text-xs"
              >
                <Send size={15} /> {t('Lipa Mishahara Yote', 'Run Monthly Payroll')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const first = s.staff[0]
                  setPayForm({
                    staffId: first?.id || '',
                    type: 'Mshahara',
                    month: currentMonth,
                    gross: String(first?.salary || 950000),
                    deduction: '0',
                    method: 'M-Pesa',
                    note: '',
                  })
                  setPayModal(true)
                }}
                className="btn-primary text-xs bg-emerald-600 hover:bg-emerald-700"
              >
                <DollarSign size={15} /> + {t('Lipa Mfanyakazi', 'Pay Employee')}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => openNewAccountModal()}
            className="btn-primary text-xs"
          >
            <UserPlus size={15} /> + {t('Sajili Akaunti', 'Add Account')}
          </button>
        </div>
      </div>

      {/* Executive KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon-wrap blue">
            <Users size={20} />
          </div>
          <div className="kpi-content">
            <small>{t('Akaunti Hai', 'Active Accounts')}</small>
            <b className="tabular-nums">{activeStaff.length} / {s.staff.length}</b>
            <span className="kpi-sub tabular-nums">
              {vesselAccountsCount} {t('wameunganishwa na boti', 'linked to boats')}
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap purple">
            <Wallet size={20} />
          </div>
          <div className="kpi-content">
            <small>{t('Bajeti / Mwezi', 'Monthly Payroll')}</small>
            <b className="tabular-nums">{tzs(monthlyBudget)}</b>
            <span className="kpi-sub">{t('Mishahara ya msingi', 'Base salaries')}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap green">
            <CheckCircle2 size={20} />
          </div>
          <div className="kpi-content">
            <small>{t('Imelipwa Mwezi Huu', 'Paid This Month')}</small>
            <b className="text-emerald-700 tabular-nums">{tzs(paidThisMonth)}</b>
            <span className="kpi-sub tabular-nums">
              {payments.filter(p => p.month === currentMonth).length} {t('miamala', 'vouchers')}
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap amber">
            <CreditCard size={20} />
          </div>
          <div className="kpi-content">
            <small>{t('Salio la Mishahara', 'Pending Payroll')}</small>
            <b className="text-amber-700 tabular-nums">{tzs(pendingPayroll)}</b>
            <span className="kpi-sub font-mono">{currentMonth}</span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setTab('staff')}
            className={`px-3 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
              tab === 'staff' ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users size={14} /> {t('Akaunti', 'Accounts')} ({s.staff.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('payroll')}
            className={`px-3 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
              tab === 'payroll' ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <DollarSign size={14} /> {t('Malipo & Posho', 'Payroll')} ({payments.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('roles')}
            className={`px-3 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
              tab === 'roles' ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Shield size={14} /> {t('Ruhusa', 'Roles')} ({Object.keys(ROLES).length})
          </button>
        </div>

        {tab !== 'roles' && (
          <div className="relative w-full sm:w-64 md:hidden">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t('Tafuta jina, boti au username...', 'Search name, boat, or username...')}
              className="input-field !pl-9 py-1.5 text-xs"
            />
          </div>
        )}
      </div>

      {/* TAB 1: EMPLOYEES, CAPTAINS & VESSEL ACCOUNTS */}
      {tab === 'staff' && (
        <>
          {/* Mobile Employee Cards — Balanced Grid & Equal Actions */}
          <div className="md:hidden flex flex-col gap-2.5">
            {filteredStaff.map(u => {
              const assignedBoat = u.assignedBoatId ? boats.find(b => b.id === u.assignedBoatId) : null
              const boatCode = assignedBoat?.code || u.assignedBoatCode || ''
              const boatName = assignedBoat?.name || u.assignedBoatName || ''
              const branchName =
                u.branch && u.branch !== 'all'
                  ? T.branches.find(b => b.id === u.branch)?.name || u.branch
                  : t('Matawi Yote (HQ)', 'All Branches (HQ)')
              const isAct = u.active !== false
              const showPay = canManage && isAct
              const showEdit = canEdit(u)

              return (
                <div key={u.id} className="mobile-card flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-10 h-10 rounded-full text-white font-bold text-xs flex items-center justify-center shrink-0 ${
                        isVesselUser(u) ? 'bg-amber-600' : 'bg-[#052d56]'
                      }`}>
                        {(u.name || 'U')
                          .split(' ')
                          .slice(0, 2)
                          .map(w => w[0])
                          .join('')
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <b className="text-sm text-slate-900 block leading-snug break-words">
                          {u.name} {u.id === me?.id && <span className="text-blue-700 text-xs">{t('(Wewe)', '(You)')}</span>}
                        </b>
                        <span className="text-[11px] text-slate-500 font-mono block leading-snug break-words">
                          @{u.username}{u.phone ? ` · ${u.phone}` : ''}
                        </span>
                      </div>
                    </div>
                    <Badge variant={isAct ? 'green' : 'red'}>
                      {isAct ? t('Hai', 'Active') : t('Amezimwa', 'Disabled')}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge variant={u.role === 'Owner' ? 'blue' : isVesselUser(u) ? 'amber' : 'neutral'}>
                          {u.role}
                        </Badge>
                        {boatCode && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold">
                            <Ship size={11} /> {boatCode}
                          </span>
                        )}
                      </div>
                      <span className="block text-[11px] text-slate-500 leading-snug break-words">
                        {boatName ? `${boatName} · ${branchName}` : branchName}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <small className="block text-[10px] text-slate-400 uppercase font-bold">{t('Mshahara', 'Salary')}</small>
                      <b className="font-mono text-sm text-slate-900 tabular-nums">{tzs(u.salary || 0)}</b>
                    </div>
                  </div>

                  <div className={`grid gap-2 pt-2 border-t border-slate-100 ${
                    showPay && showEdit ? 'grid-cols-3' : (showPay || showEdit) ? 'grid-cols-2' : 'grid-cols-1'
                  }`}>
                    <button
                      type="button"
                      onClick={() => setViewEmp({ ...u, branchName, boatLabel: boatCode ? `${boatCode} · ${boatName}` : '' })}
                      className="btn-secondary w-full justify-center text-xs min-h-[40px] py-1.5 px-2"
                    >
                      {t('Angalia', 'View')}
                    </button>
                    {showPay && (
                      <button
                        type="button"
                        onClick={() => openPayForEmployee(u)}
                        className="btn-primary w-full justify-center text-xs min-h-[40px] py-1.5 px-2 bg-emerald-600 hover:bg-emerald-700"
                      >
                        <DollarSign size={13} /> {t('Lipa', 'Pay')}
                      </button>
                    )}
                    {showEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setSaveErr('')
                          setEmpModal({
                            ...u,
                            salary: String(u.salary || 650000),
                            was: u.role,
                            pin: '',
                            assignedBoatId: u.assignedBoatId || '',
                            active: u.active !== false,
                          })
                        }}
                        className="btn-secondary w-full justify-center text-xs min-h-[40px] py-1.5 px-2"
                      >
                        <Edit3 size={13} /> {t('Hariri', 'Edit')}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop Employee Table */}
          <div className="hidden md:block">
            <DataTable
              data={filteredStaff}
              getRowId={r => r.id}
              filterTitle={t('Orodha ya Wafanyakazi & Wavuvi', 'Staff & Vessel Accounts')}
              filterSubtitle={t('Chuja wafanyakazi na manahodha kwa jina, wadhifa au tawi', 'Search and filter employees, captains, and vessel accounts')}
              searchPlaceholder={t('Tafuta jina, boti, simu au username...', 'Search name, boat, phone, or username...')}
              searchAccessor={u => `${u.name || ''} ${u.username || ''} ${u.role || ''} ${u.phone || ''} ${u.assignedBoatCode || ''} ${u.assignedBoatName || ''}`}
              filters={[
                {
                  key: 'role',
                  label: t('Wadhifa', 'Role'),
                  allLabel: t('Nyadhifa Zote', 'All Roles'),
                  accessor: u => u.role,
                },
                {
                  key: 'status',
                  label: t('Hali', 'Status'),
                  allLabel: t('Hali Zote', 'All Status'),
                  accessor: u => (u.active !== false ? t('Hai', 'Active') : t('Amezimwa', 'Disabled')),
                },
              ]}
              columns={[
                {
                  id: 'name',
                  header: t('Mfanyakazi / Mvuvi', 'Account Holder'),
                  accessorFn: u => u.name,
                  cell: ({ row }) => {
                    const u = row.original
                    const initials = (u.name || 'U')
                      .split(' ')
                      .slice(0, 2)
                      .map(w => w[0])
                      .join('')
                      .toUpperCase()
                    return (
                      <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-full text-white font-bold text-xs flex items-center justify-center shrink-0 ${
                          isVesselUser(u) ? 'bg-amber-600' : 'bg-blue-900'
                        }`}>
                          {initials}
                        </div>
                        <TableStack
                          title={
                            <span>
                              {u.name} {u.id === me?.id && <span className="text-blue-700 text-xs">{t('(Wewe)', '(You)')}</span>}
                            </span>
                          }
                          sub={`@${u.username}${u.phone ? ` · ${u.phone}` : ''}`}
                        />
                      </div>
                    )
                  },
                },
                {
                  id: 'role',
                  header: t('Wadhifa', 'Role'),
                  accessorKey: 'role',
                  cell: ({ row }) => {
                    const u = row.original
                    return (
                      <Badge variant={u.role === 'Owner' ? 'blue' : isVesselUser(u) ? 'amber' : 'neutral'}>
                        {u.role}
                      </Badge>
                    )
                  },
                },
                {
                  id: 'boat',
                  header: t('Boti / Mtumbwi', 'Assigned Boat'),
                  accessorFn: u => {
                    const assignedBoat = u.assignedBoatId ? boats.find(b => b.id === u.assignedBoatId) : null
                    const boatCode = assignedBoat?.code || u.assignedBoatCode || ''
                    const boatName = assignedBoat?.name || u.assignedBoatName || ''
                    return boatCode ? `${boatCode} ${boatName}` : t('Kituo / Nchi Kavu', 'Shore / HQ')
                  },
                  cell: ({ row }) => {
                    const u = row.original
                    const assignedBoat = u.assignedBoatId ? boats.find(b => b.id === u.assignedBoatId) : null
                    const boatCode = assignedBoat?.code || u.assignedBoatCode || ''
                    const boatName = assignedBoat?.name || u.assignedBoatName || ''
                    return boatCode ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                        <Ship size={12} /> {boatCode} · {boatName}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">{t('Kituo / Nchi Kavu', 'Shore / HQ')}</span>
                    )
                  },
                },
                {
                  id: 'branch',
                  header: t('Tawi', 'Branch'),
                  accessorFn: u =>
                    u.branch && u.branch !== 'all'
                      ? T.branches.find(b => b.id === u.branch)?.name || u.branch
                      : t('Matawi Yote (HQ)', 'All Branches (HQ)'),
                  cell: ({ getValue }) => (
                    <span className="text-xs text-slate-700 inline-flex items-center gap-1">
                      <Building2 size={13} className="text-slate-400 shrink-0" /> {getValue()}
                    </span>
                  ),
                },
                {
                  id: 'salary',
                  header: t('Mshahara / Mwezi', 'Monthly Salary'),
                  meta: { align: 'right', nowrap: true },
                  accessorFn: u => u.salary || 0,
                  cell: ({ getValue }) => <b className="font-mono text-slate-900 tabular-nums">{tzs(getValue())}</b>,
                },
                {
                  id: 'status',
                  header: t('Hali', 'Status'),
                  accessorFn: u => (u.active !== false ? t('Hai', 'Active') : t('Amezimwa', 'Disabled')),
                  cell: ({ row }) => {
                    const isAct = row.original.active !== false
                    return (
                      <Badge variant={isAct ? 'green' : 'red'}>
                        {isAct ? t('Hai', 'Active') : t('Amezimwa', 'Disabled')}
                      </Badge>
                    )
                  },
                },
                {
                  id: 'actions',
                  header: t('Vitendo', 'Actions'),
                  enableSorting: false,
                  meta: { align: 'right', nowrap: true },
                  cell: ({ row }) => {
                    const u = row.original
                    const assignedBoat = u.assignedBoatId ? boats.find(b => b.id === u.assignedBoatId) : null
                    const boatCode = assignedBoat?.code || u.assignedBoatCode || ''
                    const boatName = assignedBoat?.name || u.assignedBoatName || ''
                    const branchName =
                      u.branch && u.branch !== 'all'
                        ? T.branches.find(b => b.id === u.branch)?.name || u.branch
                        : t('Matawi Yote (HQ)', 'All Branches (HQ)')
                    const isAct = u.active !== false
                    return (
                      <div className="flex items-center justify-end gap-1.5">
                        <TableViewBtn onClick={() => setViewEmp({ ...u, branchName, boatLabel: boatCode ? `${boatCode} · ${boatName}` : '' })} />
                        {canManage && isAct && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation()
                              openPayForEmployee(u)
                            }}
                            className="btn-primary text-xs py-1 px-2.5 bg-emerald-600 hover:bg-emerald-700"
                          >
                            <DollarSign size={13} /> {t('Lipa', 'Pay')}
                          </button>
                        )}
                        {canEdit(u) && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation()
                              setSaveErr('')
                              setEmpModal({
                                ...u,
                                salary: String(u.salary || 650000),
                                was: u.role,
                                pin: '',
                                assignedBoatId: u.assignedBoatId || '',
                                active: u.active !== false,
                              })
                            }}
                            className="btn-secondary text-xs py-1 px-2.5"
                          >
                            <Edit3 size={13} /> {t('Hariri', 'Edit')}
                          </button>
                        )}
                      </div>
                    )
                  },
                },
              ]}
            />
          </div>
        </>
      )}

      {/* TAB 2: PAYROLL & PAYMENTS LEDGER */}
      {tab === 'payroll' && (
        <div className="flex flex-col gap-3">
          <div className="flex md:hidden items-center gap-1.5 overflow-x-auto no-scrollbar">
            {['All', 'Mshahara', 'Posho', 'Advance'].map(tp => (
              <button
                key={tp}
                type="button"
                onClick={() => setPayFilter(tp)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap transition ${
                  payFilter === tp
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tp === 'All' ? t('Malipo Yote', 'All Payments') : tp}
              </button>
            ))}
          </div>

          <div className="md:hidden flex flex-col gap-2.5">
            {filteredPayments.length === 0 ? (
              <div className="mobile-card text-center py-8 text-xs text-slate-400">
                {t('Hakuna rekodi za malipo ya wafanyakazi bado.', 'No employee payment records yet.')}
              </div>
            ) : (
              filteredPayments.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPayslip(p)}
                  className="mobile-card text-left w-full flex flex-col gap-2 active:scale-[0.99] transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <b className="text-sm text-slate-900 block leading-snug break-words">{p.staffName}</b>
                      <span className="font-mono text-[11px] text-blue-700 font-semibold">{p.no} · {p.date}</span>
                    </div>
                    <Badge variant={p.type === 'Mshahara' ? 'blue' : p.type === 'Posho' ? 'green' : 'amber'}>
                      {p.type}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <div className="text-slate-500">
                      <span>{p.method} · {p.month}</span>
                      {p.deduction > 0 && <span className="block text-rose-600 font-mono">-{tzs(p.deduction)}</span>}
                    </div>
                    <div className="text-right">
                      <b className="font-mono text-sm text-emerald-700 block tabular-nums">{tzs(p.net)}</b>
                      <span className="text-[11px] text-blue-700 font-semibold">{t('Payslip', 'Payslip')} &rarr;</span>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={filteredPayments}
              getRowId={r => r.id}
              filterTitle={t('Daftari la Mishahara & Posho', 'Payroll & Allowance Ledger')}
              filterSubtitle={t('Chuja risiti za mishahara kwa mfanyakazi, aina au tarehe', 'Filter payroll vouchers by employee, type, channel, or date')}
              searchPlaceholder={t('Tafuta risiti #, mfanyakazi au maelezo...', 'Search voucher #, employee, or note...')}
              searchAccessor={p => `${p.no} ${p.staffName} ${p.role} ${p.type} ${p.method} ${p.note || ''}`}
              filters={[
                {
                  key: 'type',
                  label: t('Aina', 'Type'),
                  allLabel: t('Malipo Yote', 'All Types'),
                  accessor: p => p.type,
                },
                {
                  key: 'method',
                  label: t('Njia', 'Channel'),
                  allLabel: t('Njia Zote', 'All Channels'),
                  accessor: p => p.method,
                },
              ]}
              dateAccessor={p => p.date}
              dateLabel={t('Tarehe', 'Date')}
              onRowClick={p => setPayslip(p)}
              emptyText={t('Hakuna rekodi za malipo ya wafanyakazi bado.', 'No employee payment records yet.')}
              columns={[
                {
                  id: 'no',
                  header: t('Risiti #', 'Voucher #'),
                  accessorKey: 'no',
                  cell: ({ row }) => {
                    const p = row.original
                    return (
                      <div>
                        <TableCode onClick={() => setPayslip(p)}>{p.no}</TableCode>
                        <small className="block font-mono text-[11px] text-slate-400">{p.date}</small>
                      </div>
                    )
                  },
                },
                {
                  id: 'staffName',
                  header: t('Mfanyakazi', 'Employee'),
                  accessorKey: 'staffName',
                  cell: ({ row }) => <TableStack title={row.original.staffName} sub={row.original.role} />,
                },
                {
                  id: 'type',
                  header: t('Aina & Mwezi', 'Type & Month'),
                  accessorKey: 'type',
                  cell: ({ row }) => {
                    const p = row.original
                    return (
                      <div>
                        <Badge variant={p.type === 'Mshahara' ? 'blue' : p.type === 'Posho' ? 'green' : 'amber'}>
                          {p.type}
                        </Badge>
                        <small className="block font-mono text-[11px] text-slate-400 mt-0.5">{p.month}</small>
                      </div>
                    )
                  },
                },
                {
                  id: 'gross',
                  header: t('Mshahara Ghafi', 'Gross'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'gross',
                  cell: ({ row }) => <span className="font-mono text-slate-700 tabular-nums">{tzs(row.original.gross)}</span>,
                },
                {
                  id: 'deduction',
                  header: t('Makato', 'Deductions'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'deduction',
                  cell: ({ row }) => (
                    <span className="font-mono text-rose-600 tabular-nums">
                      {row.original.deduction > 0 ? `-${tzs(row.original.deduction)}` : '-'}
                    </span>
                  ),
                },
                {
                  id: 'net',
                  header: t('Kiasi Halisi', 'Net Paid'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'net',
                  cell: ({ row }) => <b className="font-mono text-emerald-700 tabular-nums">{tzs(row.original.net)}</b>,
                },
                {
                  id: 'method',
                  header: t('Njia ya Malipo', 'Channel'),
                  accessorKey: 'method',
                  cell: ({ row }) => <TableStack title={row.original.method} sub={row.original.note || undefined} />,
                },
                {
                  id: 'actions',
                  header: t('Payslip', 'Payslip'),
                  enableSorting: false,
                  meta: { align: 'right', nowrap: true },
                  cell: ({ row }) => <TableViewBtn label={t('Payslip', 'Payslip')} onClick={() => setPayslip(row.original)} />,
                },
              ]}
            />
          </div>
        </div>
      )}

      {viewEmp && (() => {
        const empPays = (s.staffPayments || []).filter(p => p.staffId === viewEmp.id)
        const totalEmpPaid = empPays.reduce((sum, p) => sum + (p.net || 0), 0)
        return (
          <DetailModal
            title={`${t('Taarifa za Akaunti:', 'Account Details:')} ${viewEmp.name}`}
            subtitle={`@${viewEmp.username} · ${viewEmp.role} · ${viewEmp.boatLabel || viewEmp.branchName}`}
            badge={
              <Badge variant={viewEmp.active !== false ? 'green' : 'red'}>
                {viewEmp.active !== false ? t('Hai', 'Active') : t('Amezimwa', 'Disabled')}
              </Badge>
            }
            onClose={() => setViewEmp(null)}
            fields={[
              { label: t('Jina Kamili', 'Full Name'), value: viewEmp.name },
              { label: t('Jina la Kuingia', 'Username'), value: `@${viewEmp.username}`, mono: true },
              { label: t('Wadhifa', 'Role'), value: viewEmp.role },
              { label: t('Boti Aliyopangiwa', 'Assigned Boat'), value: viewEmp.boatLabel || t('Kituo / Nchi Kavu', 'Shore / HQ') },
              { label: t('Tawi / Kituo', 'Branch / Station'), value: viewEmp.branchName },
              { label: t('Namba ya Simu', 'Phone Number'), value: viewEmp.phone || '—', mono: true },
              { label: t('Mshahara wa Mwezi', 'Monthly Salary'), value: tzs(viewEmp.salary || 0), mono: true, highlight: true },
              { label: t('Jumla Aliyolipwa', 'Total Paid'), value: `${tzs(totalEmpPaid)} (${empPays.length})`, mono: true },
            ]}
            actions={
              canManage && viewEmp.active !== false && (
                <button
                  type="button"
                  onClick={() => {
                    const target = viewEmp
                    setViewEmp(null)
                    openPayForEmployee(target)
                  }}
                  className="btn-primary text-xs bg-emerald-600 hover:bg-emerald-700"
                >
                  <DollarSign size={13} /> {t('Lipa Mshahara / Posho', 'Pay Salary / Allowance')}
                </button>
              )
            }
          />
        )
      })()}

      {/* TAB 3: ROLES & PERMISSIONS */}
      {tab === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {Object.keys(ROLES).map(r => (
            <div key={r} className="panel p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <Shield size={16} className="text-blue-700" />
                  <b className="text-sm text-slate-900">{r}</b>
                </div>
                <Badge variant={r === 'Vessel Captain' || r === 'Fisherman / Crew' ? 'amber' : 'blue'}>
                  {s.staff.filter(x => x.role === r).length} {t('akaunti', 'accounts')}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {accessList(r).map(k => (
                  <span
                    key={k}
                    className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold border border-slate-200"
                  >
                    {MOD_LABELS[k] ? t(MOD_LABELS[k][0], MOD_LABELS[k][1]) : k}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL 1: ADD / EDIT EMPLOYEE OR CAPTAIN / FISHERMAN ACCOUNT */}
      {empModal && (
        <Modal
          title={isNew ? t('Sajili Akaunti Mpya', 'Create Login Account') : t('Hariri Akaunti: ', 'Edit Account: ') + empModal.name}
          subtitle={t('Chagua mvuvi/nahodha wa boti au mfanyakazi na mpe ruhusa za mfumo', 'Link a boat captain, fisherman, or shore staff member and set login access')}
          onClose={() => setEmpModal(null)}
        >
          <div className="flex flex-col gap-3">
            {/* Optional Quick-Pick from Existing Fishermen, Captains & Crew */}
            {isNew && memberDirectory.length > 0 && (
              <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-950 uppercase tracking-wide">
                  <Anchor size={13} className="text-blue-700 shrink-0" />
                  <span>{t('Chagua Mvuvi / Nahodha wa Boti (Si lazima)', 'Pick Existing Fisherman / Captain (Optional)')}</span>
                </div>
                <select
                  value={empModal.memberKey || ''}
                  onChange={e => handleSelectDirectoryMember(e.target.value)}
                  className="input-field bg-white text-xs font-semibold"
                >
                  <option value="">{t('— Au ingiza taarifa mpya hapa chini —', '— Or enter a new person below —')}</option>
                  {memberDirectory.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.sourceLabel})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <Field label={t('Jina Kamili', 'Full Name')}>
              <input
                type="text"
                placeholder={t('mf. Juma Bakari au Asha Juma', 'e.g. Juma Bakari or Asha Juma')}
                value={empModal.name}
                onChange={e => {
                  const nextName = e.target.value
                  setEmpModal(prev => ({ ...prev, name: nextName }))
                }}
                className="input-field"
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Field label={t('Namba ya Simu', 'Phone Number')}>
                <input
                  type="tel"
                  placeholder="+255 754 000 111"
                  value={empModal.phone}
                  onChange={e => setEmpModal({ ...empModal, phone: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>
              <Field label={t('Jina la Kuingia (Username)', 'Username')}>
                <input
                  type="text"
                  disabled={!isNew}
                  autoCapitalize="none"
                  placeholder="juma.bakari"
                  value={empModal.username}
                  onChange={e => setEmpModal({ ...empModal, username: e.target.value.toLowerCase().replace(/\s+/g, '') })}
                  className="input-field font-mono"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Field label={t('Wadhifa / Cheo', 'System Role')}>
                <select
                  value={empModal.role}
                  onChange={e => setEmpModal({ ...empModal, role: e.target.value })}
                  className="input-field font-semibold"
                >
                  {assignable.map(r => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label={empIsVesselRole ? t('Boti Aliyopangiwa *', 'Assigned Boat *') : t('Boti Aliyopangiwa (Hiari)', 'Assigned Boat (Optional)')}>
                <select
                  value={empModal.assignedBoatId || ''}
                  onChange={e => setEmpModal({ ...empModal, assignedBoatId: e.target.value })}
                  className="input-field font-semibold"
                >
                  <option value="">{t('— Kituo / Nchi Kavu (Hakuna Boti) —', '— Shore / No Assigned Boat —')}</option>
                  {boats.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.code || b.regNo} · {b.name} ({b.landingSite})
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Field label={t('Tawi Analofanyia Kazi', 'Branch Access')}>
                <select
                  value={empModal.branch || 'all'}
                  onChange={e => setEmpModal({ ...empModal, branch: e.target.value })}
                  className="input-field"
                >
                  <option value="all">{t('Matawi Yote (Makao Makuu)', 'All Branches (HQ)')}</option>
                  {T.branches.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label={t('Mshahara / Mwezi (TZS)', 'Monthly Salary (TZS)')}>
                <input
                  type="number"
                  value={empModal.salary}
                  onChange={e => setEmpModal({ ...empModal, salary: e.target.value })}
                  className="input-field font-mono font-bold"
                />
              </Field>
            </div>

            <Field
              label={
                isNew
                  ? t('PIN au Nywila ya Kuingia (Herufi/Namba 4+)', 'Login PIN / Password (4+ chars)')
                  : t('PIN / Nywila Mpya (Acha wazi kubakiza)', 'New PIN / Password (Leave blank to keep)')
              }
            >
              <div className="relative">
                <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="password"
                  placeholder={isNew ? 'mf. 1234 au pass123' : '••••••••'}
                  value={empModal.pin}
                  onChange={e => setEmpModal({ ...empModal, pin: e.target.value })}
                  className="input-field font-mono !pl-9"
                />
              </div>
            </Field>

            {!isNew && (
              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={empModal.active}
                  onChange={e => setEmpModal({ ...empModal, active: e.target.checked })}
                  className="w-4 h-4 rounded accent-[#052d56]"
                />
                <span>{t('Akaunti iko hai (Anaweza kuingia kwenye mfumo)', 'Account active (Can sign in)')}</span>
              </label>
            )}

            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10.5px] font-bold text-slate-500 uppercase block mb-1.5">
                {empIsVesselRole
                  ? t('Dashibodi Itakayofunguka Akijisajili Kuingia:', 'Dedicated Vessel Login Dashboard:')
                  : t('Moduli Anazoweza Kufungua:', 'Accessible Modules:')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {accessList(empModal.role).map(k => (
                  <span
                    key={k}
                    className="px-2 py-0.5 rounded bg-white text-slate-700 text-[11px] font-semibold border border-slate-200"
                  >
                    {MOD_LABELS[k] ? t(MOD_LABELS[k][0], MOD_LABELS[k][1]) : k}
                  </span>
                ))}
              </div>
            </div>

            {(empErr || saveErr) && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-semibold">
                {saveErr || empErr}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEmpModal(null)}
                className="btn-secondary w-full justify-center min-h-[44px]"
              >
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={!!empErr || savingEmp}
                onClick={saveEmployee}
                className="btn-primary w-full justify-center min-h-[44px]"
              >
                <CheckCircle2 size={15} />{' '}
                {savingEmp
                  ? t('Inahifadhi…', 'Saving…')
                  : isNew
                    ? t('Sajili Akaunti', 'Create Account')
                    : t('Hifadhi', 'Save Changes')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 2: PAY SINGLE EMPLOYEE */}
      {payModal && (
        <Modal
          title={t('Lipa Mshahara / Posho', 'Disburse Salary / Allowance')}
          subtitle={t('Malipo yanaingia moja kwa moja kwenye daftari la mishahara na matumizi', 'Automatically logs into payroll ledger and operating expenses')}
          onClose={() => setPayModal(false)}
        >
          <div className="flex flex-col gap-3">
            <Field label={t('Chagua Mfanyakazi', 'Select Employee')}>
              <select
                value={payForm.staffId}
                onChange={e => handlePayEmployeeChange(e.target.value)}
                className="input-field font-semibold"
              >
                {s.staff.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name} — {u.role} ({tzs(u.salary || 0)})
                  </option>
                ))}
              </select>
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Field label={t('Aina ya Malipo', 'Payment Type')}>
                <select
                  value={payForm.type}
                  onChange={e => setPayForm({ ...payForm, type: e.target.value })}
                  className="input-field"
                >
                  <option value="Mshahara">{t('Mshahara wa Mwezi', 'Monthly Salary')}</option>
                  <option value="Posho">{t('Posho / Bonasi', 'Allowance / Bonus')}</option>
                  <option value="Advance">{t('Mkopo wa Mshahara (Advance)', 'Salary Advance')}</option>
                </select>
              </Field>
              <Field label={t('Mwezi wa Malipo', 'Payroll Month')}>
                <input
                  type="month"
                  value={payForm.month}
                  onChange={e => setPayForm({ ...payForm, month: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Field label={t('Kiasi Ghafi (TZS)', 'Gross (TZS)')}>
                <input
                  type="number"
                  value={payForm.gross}
                  onChange={e => setPayForm({ ...payForm, gross: e.target.value })}
                  className="input-field font-mono font-bold"
                />
              </Field>
              <Field label={t('Makato (TZS)', 'Deductions (TZS)')}>
                <input
                  type="number"
                  value={payForm.deduction}
                  onChange={e => setPayForm({ ...payForm, deduction: e.target.value })}
                  className="input-field font-mono font-bold text-rose-600"
                />
              </Field>
            </div>

            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] text-emerald-800 uppercase font-bold block">
                  {t('Kiasi Halisi Anacholipwa', 'Net Payable Amount')}
                </span>
                <span className="text-lg sm:text-xl font-mono font-extrabold text-emerald-950 tabular-nums">{tzs(netPayPreview)}</span>
              </div>
              <Badge variant="green">{payForm.type}</Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Field label={t('Njia ya Malipo', 'Payment Channel')}>
                <select
                  value={payForm.method}
                  onChange={e => setPayForm({ ...payForm, method: e.target.value })}
                  className="input-field"
                >
                  <option value="M-Pesa">M-Pesa (Vodacom)</option>
                  <option value="Airtel Money">Airtel Money</option>
                  <option value="Tigo Pesa">Tigo Pesa / Mixx by Yas</option>
                  <option value="Benki (CRDB / NMB)">{t('Benki (CRDB / NMB)', 'Bank Transfer (CRDB / NMB)')}</option>
                  <option value="Pesa Taslimu">{t('Pesa Taslimu (Cash)', 'Cash Voucher')}</option>
                </select>
              </Field>

              <Field label={t('Maelezo', 'Notes')}>
                <input
                  type="text"
                  placeholder={t('mf. Mshahara wa mwezi', 'e.g. Monthly salary')}
                  value={payForm.note}
                  onChange={e => setPayForm({ ...payForm, note: e.target.value })}
                  className="input-field"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setPayModal(false)} className="btn-secondary w-full justify-center min-h-[44px]">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={!(+payForm.gross > 0)}
                onClick={submitPayEmployee}
                className="btn-primary w-full justify-center min-h-[44px] bg-emerald-600 hover:bg-emerald-700"
              >
                <CheckCircle2 size={15} /> {t('Lipa Sasa', 'Confirm & Pay')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 3: RUN BATCH MONTHLY PAYROLL */}
      {batchModal && (
        <Modal
          title={t('Lipa Mishahara ya Wote', 'Run Monthly Batch Payroll')}
          subtitle={t('Lipa wafanyakazi wote walio hai kwa mkupuo mmoja', 'Disburse base monthly salaries to all active staff at once')}
          onClose={() => setBatchModal(false)}
        >
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Field label={t('Mwezi wa Mishahara', 'Payroll Month')}>
                <input
                  type="month"
                  value={batchMonth}
                  onChange={e => setBatchMonth(e.target.value)}
                  className="input-field font-mono"
                />
              </Field>
              <Field label={t('Njia ya Malipo', 'Disbursement Channel')}>
                <select
                  value={batchMethod}
                  onChange={e => setBatchMethod(e.target.value)}
                  className="input-field"
                >
                  <option value="Benki (CRDB / NMB)">{t('Benki (CRDB / NMB)', 'Bank Transfer (CRDB / NMB)')}</option>
                  <option value="M-Pesa">M-Pesa Bulk Pay</option>
                  <option value="Pesa Taslimu">{t('Pesa Taslimu', 'Cash')}</option>
                </select>
              </Field>
            </div>

            <div className="md:hidden border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto divide-y divide-slate-100">
              {activeStaff.map(u => (
                <div key={u.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <b className="text-slate-900 block leading-snug break-words">{u.name}</b>
                    <span className="text-slate-500">{u.role}</span>
                  </div>
                  <b className="font-mono text-slate-900 shrink-0 tabular-nums">{tzs(u.salary || 0)}</b>
                </div>
              ))}
            </div>
            <div className="hidden md:block">
              <DataTable
                data={activeStaff}
                getRowId={r => r.id}
                showFilters={false}
                compact
                pageSize={5}
                columns={[
                  {
                    id: 'name',
                    header: t('Mfanyakazi', 'Employee'),
                    accessorKey: 'name',
                    cell: ({ row }) => <span className="font-semibold text-slate-900">{row.original.name}</span>,
                  },
                  {
                    id: 'role',
                    header: t('Wadhifa', 'Role'),
                    accessorKey: 'role',
                    cell: ({ row }) => <span className="text-xs text-slate-500">{row.original.role}</span>,
                  },
                  {
                    id: 'salary',
                    header: t('Mshahara', 'Salary'),
                    meta: { align: 'right', nowrap: true },
                    accessorFn: u => u.salary || 0,
                    cell: ({ getValue }) => <span className="font-mono font-bold text-slate-900 tabular-nums">{tzs(getValue())}</span>,
                  },
                ]}
              />
            </div>

            <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] text-blue-800 uppercase font-bold block">
                  {t('Jumla ya Mishahara Yote', 'Total Batch Payroll')} ({activeStaff.length})
                </span>
                <span className="text-lg sm:text-xl font-mono font-extrabold text-blue-950 tabular-nums">{tzs(monthlyBudget)}</span>
              </div>
              <Badge variant="blue">{batchMonth}</Badge>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setBatchModal(false)} className="btn-secondary w-full justify-center min-h-[44px]">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={activeStaff.length === 0}
                onClick={submitBatchPayroll}
                className="btn-primary w-full justify-center min-h-[44px] bg-emerald-600 hover:bg-emerald-700"
              >
                <CheckCircle2 size={15} /> {t('Lipa Wote', 'Disburse All')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 4: PAYSLIP RECEIPT */}
      {payslip && (
        <Modal
          title={t('Risiti ya Mshahara (Payslip)', 'Employee Payment Slip')}
          subtitle={payslip.no + ' · ' + payslip.date}
          onClose={() => setPayslip(null)}
          maxWidth="max-w-md"
        >
          <div className="flex flex-col gap-3 text-xs">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-col gap-2">
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500">{t('Mfanyakazi:', 'Employee:')}</span>
                <b className="text-slate-900">{payslip.staffName}</b>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500">{t('Wadhifa:', 'Role:')}</span>
                <b className="text-slate-900">{payslip.role}</b>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500">{t('Aina & Mwezi:', 'Type & Month:')}</span>
                <b className="text-slate-900">{payslip.type} ({payslip.month})</b>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500">{t('Kiasi Ghafi:', 'Gross Amount:')}</span>
                <b className="font-mono text-slate-900 tabular-nums">{tzs(payslip.gross)}</b>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500">{t('Makato:', 'Deductions:')}</span>
                <b className="font-mono text-rose-600 tabular-nums">-{tzs(payslip.deduction)}</b>
              </div>
              <div className="flex justify-between text-sm font-bold text-emerald-700 pt-1">
                <span>{t('Kiasi Halisi:', 'Net Paid:')}</span>
                <span className="font-mono tabular-nums">{tzs(payslip.net)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                <span>{t('Njia:', 'Channel:')} {payslip.method}</span>
                <span>{t('Aliyeidhinisha:', 'Approved by:')} {payslip.paidBy}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button type="button" onClick={() => setPayslip(null)} className="btn-secondary w-full justify-center min-h-[44px] text-xs">
                {t('Funga', 'Close')}
              </button>
              <button type="button" onClick={() => window.print()} className="btn-primary w-full justify-center min-h-[44px] text-xs">
                <Printer size={14} /> {t('Chapisha', 'Print')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
