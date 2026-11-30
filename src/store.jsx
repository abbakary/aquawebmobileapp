// ─── FishTrade ERP — Store (API-backed with Offline Resilience & Sync Queue) ─
// All state is loaded from the backend via /bootstrap and cached locally.
// On offline or slow 2G/3G networks, field officers retain their session,
// work against cached branch state, and queue mutations for automatic replay.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { getInitialLang, saveLang, spName, catName, GRADES, gradeName, normalizeGrade } from './i18n'
import { useDevice } from './device'
import {
  loadCachedSession,
  saveCachedSession,
  clearCachedSession,
  loadOutbox,
  enqueueOutboxItem,
  removeOutboxItem,
  updateOutboxItem,
  replaceQueuedRef,
} from './offline'
import * as api from './api'
import { createDemoState, DEMO_USERS } from './demoData'

const DEMO_STORAGE_KEY = 'fishtrade.demo.state.v1'
const DEMO_FLAG_KEY = 'fishtrade.demo.active.v1'
const DEMO_SYNC_CHANNEL = 'fishtrade.demo.sync.v1'

// ── Re-export pure helpers (no side-effects) ──────────────────────────────────
export { GRADES, normalizeGrade }
export const SPECIES    = ['Nile Perch', 'Tilapia', 'Dagaa (Sardines)', 'Catfish']
export const SITES      = ['Mwanza (Kirumba Mwaloni)', 'Kigoma (Katonga BMU)', 'Musoma (Mwigobero)', 'Ukerewe (Nansio)', 'Bukoba (Kemondo)']
export function getAllLandingSites(s, tenant) {
  const seen = new Set()
  const out = []
  const push = v => {
    const clean = String(v || '').trim()
    if (!clean) return
    const key = clean.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push(clean)
  }
  SITES.forEach(push)
  ;(tenant?.branches || []).forEach(b => push(b?.site || b?.name))
  ;(s?.boats || []).forEach(b => push(b?.landingSite))
  ;(s?.suppliers || []).forEach(sup => push(sup?.site))
  ;(s?.fuelTanks || []).forEach(tk => push(tk?.location))
  return out
}
export const COLD_ROOMS = ['Main Cold Room (0°C to 2°C)', 'Landing Holding Chiller', 'Blast Freezer (-18°C)']

export const ROLES = {
  Owner:              0,
  'General Manager':  0,
  'Vessel Captain':   ['captain'],
  'Fisherman / Crew': ['captain'],
  'Purchasing Officer': ['home', 'fleet', 'safety', 'captain', 'buy', 'fuel', 'maintenance', 'gear', 'catering', 'investment', 'advances', 'stock', 'transport', 'reports', 'crew', 'suppliers'],
  'Quality Inspector': ['home', 'fleet', 'quality', 'stock', 'reports'],
  Storekeeper:        ['home', 'fleet', 'stock', 'fuel', 'maintenance', 'gear', 'quality', 'reports', 'crew'],
  Accountant:         ['home', 'fleet', 'safety', 'bi', 'hq', 'payments', 'fuel', 'maintenance', 'gear', 'catering', 'investment', 'advances', 'settlement', 'expenses', 'suppliers', 'sales', 'transport', 'reports', 'crew'],
  'Sales Officer':    ['home', 'sales', 'transport', 'stock', 'reports'],
  'Transport Officer':['home', 'fleet', 'safety', 'transport', 'maintenance'],
  Auditor:            ['home', 'fleet', 'safety', 'bi', 'hq', 'buy', 'fuel', 'maintenance', 'gear', 'catering', 'investment', 'advances', 'settlement', 'stock', 'sales', 'suppliers', 'quality', 'payments', 'transport', 'expenses', 'compliance', 'audit', 'reports', 'crew']
}

const VESSEL_LINKS_KEY = 'fishtrade.vessel_links.v1'
const loadVesselLinks = () => {
  try {
    return JSON.parse(localStorage.getItem(VESSEL_LINKS_KEY) || '{}') || {}
  } catch {
    return {}
  }
}
const saveVesselLink = (username, meta) => {
  if (!username) return
  try {
    const all = loadVesselLinks()
    all[String(username).trim().toLowerCase()] = meta
    localStorage.setItem(VESSEL_LINKS_KEY, JSON.stringify(all))
  } catch {}
}
const mergeStaffVesselMeta = (staffList = []) => {
  const links = loadVesselLinks()
  return staffList.map(u => {
    const meta = links[(u.username || '').toLowerCase()]
    if (!meta) return { active: u.active !== false, ...u }
    return {
      active: u.active !== false,
      ...u,
      assignedBoatId: u.assignedBoatId || meta.assignedBoatId || '',
      assignedBoatCode: u.assignedBoatCode || meta.assignedBoatCode || '',
      assignedBoatName: u.assignedBoatName || meta.assignedBoatName || '',
      fishermanId: u.fishermanId || meta.fishermanId || '',
      supId: u.supId || meta.supId || '',
      memberPosition: u.memberPosition || meta.memberPosition || '',
      salary: u.salary ?? meta.salary ?? 0,
      role: meta.vesselRole || u.role,
      module_keys: u.module_keys?.length ? u.module_keys : (meta.vesselRole ? ['captain'] : undefined),
    }
  })
}

export const isVesselUser = user => Boolean(
  user && (
    user.role === 'Vessel Captain' ||
    user.role === 'Fisherman / Crew' ||
    user.username === 'captain' ||
    (Array.isArray(user.module_keys) && user.module_keys.length === 1 && user.module_keys[0] === 'captain')
  )
)

export const getDefaultHomeTab = user => (isVesselUser(user) ? 'captain' : 'home')

export const uid    = p => p + Math.random().toString(36).slice(2, 8)
export const nowL   = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) }
export const today  = () => new Date().toISOString().slice(0, 10)
export const tot    = b  => (b.kg || 0) * (b.price || 0)
export const trCost = s  => (s.trips || []).reduce((t, x) => t + (x.cost || 0), 0)
export const H      = s  => { let h = 5381; for (const c of 'ft' + s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h) }

export const batchDeduction = (s, b) => {
  if (+b.ded > 0) return +b.ded
  return (s.settlements || []).filter(st => st.supId === b.sup && (st.purId === b.pur || st.purId === b.id))
    .reduce((a, st) => a + (+st.fuelDeducted || 0) + (+st.maintDeducted || 0), 0)
}
export const batchNet    = (s, b) => Math.max(0, tot(b) - batchDeduction(s, b))
export const payStatusOf = (net, paid) => net - paid <= 0.5 ? 'paid' : paid > 0 ? 'partial' : 'unpaid'

export const supBal = (s, id) => {
  const netPayable = (s.batches || []).filter(b => b.sup === id)
    .reduce((a, b) => a + Math.max(0, ((+b.kg || 0) * (+b.price || 0)) - (+b.ded || 0)), 0)
  const paid = (s.pays || []).filter(p => p.sup === id).reduce((a, p) => a + (+p.amt || 0), 0)
  return Math.max(0, netPayable - paid)
}

export const supFuelDebt = (s, id) => {
  const debit      = (s.fuelIssues   || []).filter(f => f.supId === id).reduce((a, f) => a + (f.total || 0), 0)
  const directPaid = (s.fuelIssues   || []).filter(f => f.supId === id).reduce((a, f) => a + (f.paid || 0), 0)
  const extraPaid  = (s.fuelPayments || []).filter(p => p.supId === id).reduce((a, p) => a + (p.amt || 0), 0)
  const settled    = (s.settlements  || []).filter(st => st.supId === id).reduce((a, st) => a + (st.fuelDeducted || 0), 0)
  return Math.max(0, debit - directPaid - extraPaid - settled)
}

export const supMaintDebt = (s, id) => {
  const debit   = (s.maintenanceOrders || []).filter(m => m.supId === id).reduce((a, m) => a + (m.recoverable || 0), 0)
  const paid    = (s.maintPayments     || []).filter(p => p.supId === id).reduce((a, p) => a + (p.amt || 0), 0)
  const settled = (s.settlements       || []).filter(st => st.supId === id).reduce((a, st) => a + (st.maintDeducted || 0), 0)
  return Math.max(0, debit - paid - settled)
}

export const supAccountStatement = (s, id) => {
  const batches = (s.batches || []).filter(b => b.sup === id)
  const totalCatchValue      = batches.reduce((a, b) => a + ((+b.kg || 0) * (+b.price || 0)), 0)
  const totalCatchDeductions = batches.reduce((a, b) => a + (+b.ded || 0), 0)
  const totalCatchNet        = Math.max(0, totalCatchValue - totalCatchDeductions)
  const totalCatchPaid = (s.pays || []).filter(p => p.sup === id).reduce((a, p) => a + (+p.amt || 0), 0)
  const fishOwed  = Math.max(0, totalCatchNet - totalCatchPaid)
  const fuelDebt  = supFuelDebt(s, id)
  const maintDebt = supMaintDebt(s, id)
  const totalDebt = fuelDebt + maintDebt
  const netBalance = fishOwed - totalDebt

  return {
    totalCatchValue,
    totalCatchDeductions,
    totalCatchNet,
    totalCatchPaid,
    fishOwed,
    fuelDebt,
    maintDebt,
    totalDebt,
    netBalance,
  }
}

export const cusBal = (s, id) =>
  (s.sales || []).filter(x => x.cus === id).reduce((a, x) => a + (x.kg * x.price) - (x.paid || 0), 0)

export const stock = s => {
  const m = {}
  ;(s.batches || []).filter(b => b.st === 'accepted' && b.rem > 0).forEach(b => {
    const k = b.sp + '|' + normalizeGrade(b.grade || 'Large'); m[k] = (m[k] || 0) + b.rem
  })
  return m
}

export const landed = (s, b) => {
  const tripSum = (s.trips || []).filter(t => t.ref === b.id).reduce((a, t) => a + t.cost, 0)
  return b.price + tripSum / (b.kg || 1)
}

export const refLabel = (s, t) =>
  (s.batches || []).find(x => x.id === t.ref)?.no ||
  (s.sales || []).find(x => x.id === t.ref)?.no || '-'

export const supPurchaseStatus = (s, id) => {
  const purchases = (s.batches || [])
    .filter(b => b.sup === id)
    .slice()
    .sort((a, b) => (a.date + (a.at || '')).localeCompare(b.date + (b.at || '')))
  const pays = (s.pays || []).filter(p => p.sup === id)
  const direct = {}
  let pool = 0
  pays.forEach(p => {
    if (p.pur && purchases.some(b => b.pur === p.pur)) {
      direct[p.pur] = (direct[p.pur] || 0) + (+p.amt || 0)
    } else {
      pool += +p.amt || 0
    }
  })
  const rows = purchases.map(b => {
    const net = batchNet(s, b)
    const tagged = direct[b.pur] || 0
    const paid = Math.min(tagged, net)
    if (tagged > net) pool += tagged - net
    return { batch: b, net, paid, balance: Math.max(0, net - paid), status: 'unpaid' }
  })
  rows.forEach(r => {
    if (r.balance > 0 && pool > 0) {
      const take = Math.min(pool, r.balance)
      r.paid += take
      pool -= take
    }
  })
  rows.forEach(r => { r.status = payStatusOf(r.net, r.paid) })
  return rows
}

export const getFishermanLedger = (s, id) =>
  (s.fishermanLedger || []).filter(e => e.supId === id)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))

export const PLANS = [
  { id: 'Starter',    price: 49000,  branches: 1,  users: 5,   note: 'One landing site branch' },
  { id: 'Business',   price: 149000, branches: 5,  users: 25,  note: 'Multi-branch value chain + HQ analytics' },
  { id: 'Enterprise', price: 399000, branches: 99, users: 999, note: 'Unlimited branches' }
]

export const PERMISSIONS_LIST = [
  { key: 'canBuy',            label: 'Record Catch Weigh-in & Purchases',    group: 'Fish Trade' },
  { key: 'canPay',            label: 'Disburse Catch Payments',              group: 'Fish Trade' },
  { key: 'canInspectQuality', label: 'HACCP Quality & Inspection',           group: 'Fish Trade' },
  { key: 'canManageSales',    label: 'Factory Sales & Invoicing',            group: 'Fish Trade' },
  { key: 'canIssueFuel',      label: 'Dispense Fuel to Vessels',             group: 'Lake Operations' },
  { key: 'canApproveAdvances',label: 'Approve Cash Advances',                group: 'Lake Operations' },
  { key: 'canManageGear',     label: 'Issue Fishing Gear & Assets',          group: 'Lake Operations' },
  { key: 'canManageFleet',    label: 'Fleet Maintenance Work Orders',        group: 'Lake Operations' },
  { key: 'canSettleSeason',   label: 'Season Settlement & Closing',          group: 'Lake Operations' },
  { key: 'canViewReports',    label: 'Financial & Operational Reports',      group: 'Governance & BI' },
  { key: 'canManageStaff',    label: 'Manage Staff & Security Access',       group: 'Governance & BI' },
  { key: 'canExport',         label: 'Export Data & Official Documents',     group: 'Governance & BI' },
]

export const canUserDo = (user, key) => {
  if (!user) return false
  if (user.role === 'Owner' || user.role === 'General Manager') return true
  if (user.permissions && typeof user.permissions[key] === 'boolean') return user.permissions[key]
  return false
}

export const getUserAllowedModules = user => {
  if (!user) return []
  if (user.role === 'Owner' || user.role === 'General Manager') return user.module_keys?.length ? user.module_keys : Object.keys(ROLES).flatMap(() => [])
  if (user.module_keys?.length) return user.module_keys
  const r = ROLES[user.role]
  return r === 0 || !r ? [] : r
}

export const canUserAccessModule = (user, key) => {
  if (!user) return false
  if (user.role === 'Owner') return true
  if (user.role === 'General Manager' && !user.module_keys?.length) return true
  return getUserAllowedModules(user).includes(key)
}

// ── Unified Fleet, Location & Safety Helpers ─────────────────────────────────
export const getLocationFreshness = (capturedAt, signalQuality) => {
  if (!capturedAt || signalQuality === 'None') {
    return { state: 'unavailable', minutes: null, labelSw: 'Haipatikani', labelEn: 'Unavailable' }
  }
  const diffMs = Math.max(0, Date.now() - new Date(capturedAt).getTime())
  const mins = Math.round(diffMs / 60000)
  if (mins <= 10) {
    return {
      state: 'live',
      minutes: mins,
      labelSw: mins <= 1 ? 'Mubashara sasa hivi' : `Mubashara · dk ${mins}`,
      labelEn: mins <= 1 ? 'Live · Just now' : `Live · ${mins}m ago`,
    }
  }
  if (mins <= 60) {
    return {
      state: 'recent',
      minutes: mins,
      labelSw: `Hivi karibuni · dk ${mins}`,
      labelEn: `Recent · ${mins}m ago`,
    }
  }
  const hrs = Math.floor(mins / 60)
  return {
    state: 'stale',
    minutes: mins,
    labelSw: hrs >= 24 ? `Zamani · siku ${Math.floor(hrs / 24)}` : `Zamani · saa ${hrs}`,
    labelEn: hrs >= 24 ? `Stale · ${Math.floor(hrs / 24)}d ago` : `Stale · ${hrs}h ago`,
  }
}

export const getBoatLocationHistory = (s, boatId) =>
  (s?.locationReports || [])
    .filter(r => r.boatId === boatId)
    .slice()
    .sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime())

export const getLatestBoatLocation = (s, boatId) => getBoatLocationHistory(s, boatId)[0] || null

export const getActiveBoatTrip = (s, boatId) =>
  (s?.boatTrips || []).find(tr => tr.boatId === boatId && (tr.status === 'Active' || tr.status === 'Overdue')) || null

export const getOpenBoatIncidents = (s, boatId) =>
  (s?.safetyIncidents || []).filter(i => i.boatId === boatId && i.status !== 'Closed' && i.status !== 'Cancelled')

export const INCIDENT_STEPS = [
  'Reported',
  'Acknowledged',
  'Assigned',
  'Assistance Dispatched',
  'Assistance Arrived',
  'Resolved',
  'Closed',
]

// ── Context ───────────────────────────────────────────────────────────────────
const C = createContext()
export const useS = () => useContext(C)

export function Store({ children }) {
  const device = useDevice()
  const [lang, setLangState] = useState(getInitialLang)
  const setLang = next => { setLangState(next); saveLang(next) }
  const t = (sw, en) => (lang === 'sw' ? sw : en)
  const spLabel = sp => spName(sp, lang)
  const catLabel = cat => catName(cat, lang)
  const gradeLabel = g => gradeName(g, lang)

  const [isDemo, setIsDemo] = useState(() => {
    try {
      return localStorage.getItem(DEMO_FLAG_KEY) === '1'
    } catch {
      return false
    }
  })
  const [demoOffline, setDemoOffline] = useState(false)

  const [authState, setAuthState] = useState({
    loading: true,
    error: null,
    offlineHydrated: false,
    user: null,
    tenant: null,
    staff: [],
    branches: [],
    activeBranchId: null,
    branchData: {},
  })

  const [pendingQueue, setPendingQueue] = useState(() => loadOutbox())
  const [syncing, setSyncing] = useState(false)
  const [lastSyncAt, setLastSyncAt] = useState(null)
  const [syncError, setSyncError] = useState(null)
  const syncingRef = useRef(false)
  const skipDemoBroadcastRef = useRef(false)
  const demoChannelRef = useRef(null)

  const bid = authState.activeBranchId
  const branchState = bid ? (authState.branchData[bid] || {}) : null
  const s = branchState
    ? { ...branchState, staff: authState.staff, me: authState.user?.id, role: authState.user?.role }
    : null

  // Persist session snapshot locally whenever authenticated data updates + broadcast in demo mode
  useEffect(() => {
    if (!authState.loading && authState.user) {
      saveCachedSession(authState)
      if (isDemo) {
        if (skipDemoBroadcastRef.current) {
          skipDemoBroadcastRef.current = false
          return
        }
        try {
          localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(authState))
        } catch {}
        try {
          if (demoChannelRef.current) {
            demoChannelRef.current.postMessage({
              branchData: authState.branchData,
              staff: authState.staff,
              branches: authState.branches,
              tenant: authState.tenant,
            })
          }
        } catch {}
      }
    }
  }, [authState, isDemo])

  // Real-time cross-tab sync in Demo Mode (Captain tab -> Manager Control Room tab instantaneously)
  useEffect(() => {
    if (!isDemo) return
    const applyRemoteDemo = payload => {
      if (!payload || !payload.branchData) return
      skipDemoBroadcastRef.current = true
      setAuthState(prev => ({
        ...prev,
        branchData: payload.branchData,
        staff: payload.staff || prev.staff,
        branches: payload.branches || prev.branches,
        tenant: payload.tenant || prev.tenant,
      }))
    }

    let bc = null
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(DEMO_SYNC_CHANNEL)
        demoChannelRef.current = bc
        bc.onmessage = ev => applyRemoteDemo(ev?.data)
      }
    } catch {}

    const onStorage = ev => {
      if (ev.key !== DEMO_STORAGE_KEY || !ev.newValue) return
      try {
        applyRemoteDemo(JSON.parse(ev.newValue))
      } catch {}
    }
    window.addEventListener('storage', onStorage)

    return () => {
      window.removeEventListener('storage', onStorage)
      try {
        if (bc) bc.close()
      } catch {}
      demoChannelRef.current = null
    }
  }, [isDemo])

  const setBranchData = useCallback((branchId, data) => {
    setAuthState(prev => ({
      ...prev,
      branchData: { ...prev.branchData, [branchId]: data }
    }))
  }, [])

  const patchBranchData = useCallback((branchId, patch) => {
    setAuthState(prev => {
      const current = prev.branchData[branchId] || {}
      return {
        ...prev,
        branchData: { ...prev.branchData, [branchId]: { ...current, ...patch } }
      }
    })
  }, [])

  // ── Standard optimistic + rollback mutation ─────────────────────────────────
  const mutation = useCallback(async (optimistic, apiCall, rollback) => {
    let snapshot = null
    if (bid) {
      setAuthState(prev => {
        snapshot = prev.branchData[bid] ?? null
        return prev
      })
    }
    if (optimistic && bid) {
      patchBranchData(bid, optimistic(snapshot || {}))
    }
    try {
      return await apiCall()
    } catch (err) {
      if (rollback) rollback(err)
      else if (snapshot !== null && bid) setBranchData(bid, snapshot)
      throw err
    }
  }, [bid, patchBranchData, setBranchData])

  // ── Offline-resilient mutation helper ───────────────────────────────────────
  // Tries online first when connected; if offline or network/timeout occurs,
  // commits local optimistic state AND queues a replayable outbox item.
  const queueOrRun = useCallback(async ({
    op,
    label,
    payload,
    tempId = null,
    applyLocal,
    runOnline,
  }) => {
    const queueOffline = (asDeliveredDemo = false) => {
      let localRes = null
      if (applyLocal && bid) {
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          const applied = applyLocal(cur, prev, asDeliveredDemo)
          const nextBranch = applied?.branchPatch ? { ...cur, ...applied.branchPatch } : applied
          localRes = applied?.result ?? null
          return {
            ...prev,
            branchData: { ...prev.branchData, [bid]: nextBranch },
          }
        })
      }
      if (asDeliveredDemo) {
        return { demoOk: true, ...(localRes || {}) }
      }
      const { queue } = enqueueOutboxItem({ op, label, branchId: bid, payload, tempId })
      setPendingQueue(queue)
      return { offlineQueued: true, ...(localRes || {}) }
    }

    const effectivelyOffline = demoOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)
    if (effectivelyOffline) {
      return queueOffline(false)
    }

    if (isDemo) {
      return queueOffline(true)
    }

    try {
      const res = await runOnline()
      return res
    } catch (err) {
      if (api.isLikelyNetworkError(err)) {
        return queueOffline(false)
      }
      throw err
    }
  }, [bid, isDemo, demoOffline])

  // ── Replay a single queued outbox command ───────────────────────────────────
  const executeOutboxEntry = useCallback(async entry => {
    const b = entry.branchId
    const p = entry.payload || {}
    let realId = null

    switch (entry.op) {
      case 'setActiveSeason':
        await api.setActiveSeason(b, p.seasonId)
        break
      case 'addSeason':
        await api.addSeason(b, p)
        break
      case 'addSup': {
        const r = await api.createCollectionItem(b, 'suppliers', p)
        realId = r.item?.id
        break
      }
      case 'addCus': {
        const r = await api.createCollectionItem(b, 'customers', p)
        realId = r.item?.id
        break
      }
      case 'buy': {
        const r = await api.recordPurchase(b, p)
        realId = r.batch?.id
        if (r.version) api.saveVersion(b, r.version)
        break
      }
      case 'inspect':
        await api.inspectBatch(b, p.id, p.data)
        break
      case 'transfer':
        await api.transferBatch(b, p.id, p.to)
        break
      case 'waste':
        await api.recordWaste(b, p.id, p.kg, p.why)
        break
      case 'pay':
        await api.paySupplier(b, p)
        break
      case 'sell': {
        const r = await api.recordSale(b, p)
        realId = r.sale?.id
        break
      }
      case 'receive':
        await api.receiveSalePayment(b, p.id, p.amt, p.method || 'Bank RTGS')
        break
      case 'dispatch':
        await api.dispatchSale(b, p.id, p.data)
        break
      case 'addExp':
        await api.recordExpense(b, p)
        break
      case 'addComp':
        await api.addPermit(b, p)
        break
      case 'addTrip':
        await api.recordTrip(b, p)
        break
      case 'issueFuel':
        await api.issueFuel(b, p)
        break
      case 'receiveFuel':
        await api.receiveFuel(b, p)
        break
      case 'payFuelDebt':
        await api.payFuelDebt(b, p)
        break
      case 'addWorkOrder': {
        const r = await api.createWorkOrder(b, p)
        realId = r.work_order?.id
        break
      }
      case 'updateWorkOrder':
        await api.updateWorkOrderStatus(b, p.id, p.status)
        break
      case 'addSparePart':
        await api.createCollectionItem(b, 'spareParts', p)
        break
      case 'addBoat': {
        const r = await api.createCollectionItem(b, 'boats', p)
        realId = r.item?.id
        break
      }
      case 'updateBoat':
        await api.patchCollectionItem(b, 'boats', p.id, p.patch)
        break
      case 'addGearItem':
        await api.createCollectionItem(b, 'gearItems', p)
        break
      case 'issueGear':
        await api.issueGear(b, p)
        break
      case 'returnGear':
        await api.returnGear(b, p.issueId, p.data)
        break
      case 'addCook':
        await api.createCollectionItem(b, 'cateringCooks', p)
        break
      case 'issueCookAdvance':
        await api.issueCookAdvance(b, p)
        break
      case 'recordCateringExpense':
        await api.recordCateringExpense(b, p)
        break
      case 'requestAdvance':
        await api.requestAdvance(b, p)
        break
      case 'approveAdvance':
        await api.approveAdvance(b, p.id, p.data)
        break
      case 'repayAdvance':
        await api.repayAdvance(b, p.id, p.data)
        break
      case 'addBoatProject': {
        const r = await api.createBoatProject(b, p)
        realId = r.project?.id
        break
      }
      case 'updateProjectProgress':
        await api.updateProjectProgress(b, p.id, p.data)
        break
      case 'addProjectPayment':
        await api.recordProjectPayment(b, p.id, p.data)
        break
      case 'assignBoatCrew':
        await api.assignCrew(b, p)
        break
      case 'createKibaluaEngagement': {
        const r = await api.createKibalua(b, p)
        realId = r.engagement?.id
        break
      }
      case 'completeKibaluaEngagement':
        await api.settleKibalua(b, p.id, p.data)
        break
      case 'processFishermanExit':
        await api.fishermanExit(b, p)
        break
      case 'allocateBoatExpense':
        await api.allocateBoatExpense(b, p)
        break
      case 'createSeasonSettlement':
        await api.createFullSettlement(b, p)
        break
      case 'createFishermanAccount': {
        let supId = p.existingSupId || ''
        if (supId) {
          if (p.supplierPatch) {
            await api.patchCollectionItem(b, 'suppliers', supId, p.supplierPatch).catch(() => {})
          }
          realId = supId
        } else if (p.supplier) {
          const r = await api.createCollectionItem(b, 'suppliers', p.supplier)
          realId = r.item?.id
          supId = realId || ''
        }
        let boatId = p.existingBoatId || ''
        if (boatId) {
          await api.patchCollectionItem(b, 'boats', boatId, {
            ...(p.boatPatch || {}),
            ownerId: supId || p.boatPatch?.ownerId || '',
            captainId: supId || p.boatPatch?.captainId || '',
          })
        } else if (p.boat) {
          const boatRes = await api.createCollectionItem(b, 'boats', {
            ...p.boat,
            ownerId: supId || p.boat.ownerId || '',
            captainId: supId || p.boat.captainId || '',
          })
          boatId = boatRes.item?.id || ''
        }
        if (Array.isArray(p.crewAssignments)) {
          for (const ca of p.crewAssignments) {
            await api.assignCrew(b, { ...ca, boat_id: boatId || ca.boat_id, supplier_id: supId || ca.supplier_id }).catch(() => {})
          }
        }
        break
      }
      case 'updateBoatCrew':
        await api.patchCollectionItem(b, 'boats', p.boatId, { crewMembers: p.crewMembers })
        if (p.crewAssignment) {
          await api.assignCrew(b, p.crewAssignment).catch(() => {})
        }
        break
      case 'updateCrewAssignment':
        await api.patchCollectionItem(b, 'boatCrewAssignments', p.id, p.patch)
        break
      case 'reportLocation': {
        const rep = p.report || {
          id: p.id || uid('loc_'),
          boatId: p.boatId,
          tripId: p.tripId || null,
          lat: +p.lat,
          lng: +p.lng,
          accuracyM: +p.accuracyM || 15,
          source: p.source || 'GPS (Live)',
          capturedAt: p.capturedAt || new Date().toISOString(),
          receivedAt: new Date().toISOString(),
          batteryPct: p.batteryPct ?? 72,
          signalQuality: p.signalQuality || 'Strong',
          speedKnots: +p.speedKnots || 0,
          heading: +p.heading || 0,
          areaName: p.areaName || 'Lake Victoria Patrol Zone',
          syncState: 'Delivered',
          note: p.note || '',
          clientEventId: p.clientEventId,
          offlinePending: false,
        }
        await api.createCollectionItem(b, 'locationReports', rep)
        break
      }
      case 'reportSafetyIncident': {
        if (p.locReport) {
          await api.createCollectionItem(b, 'locationReports', {
            ...p.locReport,
            offlinePending: false,
            syncState: 'Delivered',
            receivedAt: new Date().toISOString(),
          }).catch(() => {})
        }
        if (p.incident) {
          await api.createCollectionItem(b, 'safetyIncidents', {
            ...p.incident,
            offlinePending: false,
            syncState: 'Delivered',
            receivedAt: new Date().toISOString(),
          })
        }
        break
      }
      default:
        break
    }

    if (entry.tempId && realId) {
      replaceQueuedRef(entry.tempId, realId)
    }
  }, [])

  const refreshFromServer = useCallback(async () => {
    const boot = await api.bootstrap()
    const branches = boot.branches || []
    const branchData = {}
    branches.forEach(b => {
      if (b.state) branchData[b.id] = b.state
      if (b.version) api.saveVersion(b.id, b.version)
    })
    setAuthState(prev => ({
      ...prev,
      offlineHydrated: false,
      user: boot.user,
      tenant: boot.tenant,
      staff: boot.staff || [],
      branches,
      activeBranchId: prev.activeBranchId && branches.some(x => x.id === prev.activeBranchId)
        ? prev.activeBranchId
        : (branches[0]?.id || null),
      branchData,
    }))
    return boot
  }, [])

  const syncNow = useCallback(async () => {
    if (syncingRef.current) return { synced: 0, remaining: loadOutbox().length }
    if (demoOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return { synced: 0, remaining: loadOutbox().length, offline: true }
    }

    if (isDemo) {
      const queued = loadOutbox()
      if (!queued.length) return { synced: 0, remaining: 0 }
      syncingRef.current = true
      setSyncing(true)
      const clientIds = new Set(queued.map(q => q.payload?.clientEventId).filter(Boolean))
      setAuthState(prev => {
        const cur = prev.branchData[bid] || {}
        return {
          ...prev,
          branchData: {
            ...prev.branchData,
            [bid]: {
              ...cur,
              locationReports: (cur.locationReports || []).map(r =>
                clientIds.has(r.clientEventId) || r.offlinePending
                  ? { ...r, offlinePending: false, syncState: 'Delivered', receivedAt: new Date().toISOString() }
                  : r
              ),
              safetyIncidents: (cur.safetyIncidents || []).map(inc =>
                clientIds.has(inc.clientEventId) || inc.offlinePending
                  ? { ...inc, offlinePending: false, syncState: 'Delivered', receivedAt: new Date().toISOString() }
                  : inc
              ),
            },
          },
        }
      })
      queued.forEach(item => removeOutboxItem(item.id))
      setPendingQueue([])
      setLastSyncAt(new Date().toISOString())
      syncingRef.current = false
      setSyncing(false)
      return { synced: queued.length, remaining: 0 }
    }

    if (!api.getToken()) return { synced: 0, remaining: loadOutbox().length }

    syncingRef.current = true
    setSyncing(true)
    setSyncError(null)
    let syncedCount = 0

    try {
      while (true) {
        const current = loadOutbox()
        if (!current.length) break
        const head = current[0]
        try {
          await executeOutboxEntry(head)
          const next = removeOutboxItem(head.id)
          setPendingQueue(next)
          syncedCount += 1
        } catch (err) {
          if (api.isLikelyNetworkError(err)) {
            setSyncError('Connection interrupted — will resume automatically when online.')
            break
          }
          // Record error on item without losing user data
          const next = updateOutboxItem(head.id, {
            attempts: (head.attempts || 0) + 1,
            lastError: err?.message || 'Sync error',
          })
          setPendingQueue(next)
          setSyncError(err?.message || 'Some queued actions need attention.')
          break
        }
      }

      if (syncedCount > 0) {
        setLastSyncAt(new Date().toISOString())
        try {
          await refreshFromServer()
        } catch {
          // ignore refresh failure if network dropped right after drain
        }
      }
      return { synced: syncedCount, remaining: loadOutbox().length }
    } finally {
      syncingRef.current = false
      setSyncing(false)
    }
  }, [executeOutboxEntry, refreshFromServer, isDemo, demoOffline, bid])

  const clearFailedQueueItem = useCallback(id => {
    const next = removeOutboxItem(id)
    setPendingQueue(next)
  }, [])

  // ── Bootstrap on mount (offline-resilient + instant demo restoration) ────────
  useEffect(() => {
    try {
      if (localStorage.getItem(DEMO_FLAG_KEY) === '1') {
        const savedDemo = localStorage.getItem(DEMO_STORAGE_KEY)
        const parsed = savedDemo ? JSON.parse(savedDemo) : null
        const demoBoot = parsed && parsed.user ? parsed : createDemoState()
        setIsDemo(true)
        setAuthState({ ...demoBoot, loading: false, error: null, offlineHydrated: false })
        return
      }
    } catch {}

    if (!api.getToken()) {
      setAuthState(prev => ({ ...prev, loading: false }))
      return
    }
    api.bootstrap()
      .then(boot => {
        const branches = boot.branches || []
        const activeBranchId = branches[0]?.id || null
        const branchData = {}
        branches.forEach(b => {
          if (b.state) branchData[b.id] = b.state
          if (b.version) api.saveVersion(b.id, b.version)
        })
        setAuthState({
          loading: false,
          error: null,
          offlineHydrated: false,
          user: boot.user,
          tenant: boot.tenant,
          staff: boot.staff || [],
          branches,
          activeBranchId,
          branchData,
        })
      })
      .catch(err => {
        if (err?.isUnauthorized) {
          api.clearToken()
          clearCachedSession()
          setAuthState(prev => ({ ...prev, loading: false }))
          return
        }
        // Offline / slow network fallback: hydrate last cached session!
        const cached = loadCachedSession()
        if (cached) {
          setAuthState({
            loading: false,
            error: null,
            offlineHydrated: true,
            user: cached.user,
            tenant: cached.tenant,
            staff: cached.staff || [],
            branches: cached.branches || [],
            activeBranchId: cached.activeBranchId || cached.branches?.[0]?.id || null,
            branchData: cached.branchData || {},
          })
        } else {
          setAuthState(prev => ({ ...prev, loading: false, error: err?.message || 'Unable to connect' }))
        }
      })
  }, [])

  // ── Auto-sync when connectivity returns ─────────────────────────────────────
  useEffect(() => {
    if (!demoOffline && device.isOnline && authState.user && pendingQueue.length > 0 && !syncingRef.current) {
      const timer = setTimeout(() => { syncNow() }, 900)
      return () => clearTimeout(timer)
    }
  }, [demoOffline, device.isOnline, authState.user, pendingQueue.length, syncNow])

  // ── Live background poll in real backend mode so Manager Control Room stays fresh ──
  useEffect(() => {
    if (isDemo || demoOffline || !authState.user || !device.isOnline) return
    const pull = () => {
      if (document.visibilityState === 'visible' && !syncingRef.current) {
        refreshFromServer().catch(() => {})
      }
    }
    const timer = setInterval(pull, 15000)
    window.addEventListener('focus', pull)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', pull)
    }
  }, [isDemo, demoOffline, authState.user, device.isOnline, refreshFromServer])

  // ── Auth & Demo Actions ──────────────────────────────────────────────────────
  const x = {
    enterDemo: (username = 'manager') => {
      let existing = null
      try {
        const raw = localStorage.getItem(DEMO_STORAGE_KEY)
        if (raw) existing = JSON.parse(raw)
      } catch {}
      const demoState = existing && existing.branchData ? existing : createDemoState()
      const chosenUser = DEMO_USERS.find(u => u.username === username) || DEMO_USERS[1]
      const nextState = { ...demoState, user: chosenUser, loading: false, error: null, offlineHydrated: false }
      try {
        localStorage.setItem(DEMO_FLAG_KEY, '1')
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(nextState))
      } catch {}
      setIsDemo(true)
      setAuthState(nextState)
      return Promise.resolve(nextState)
    },

    switchDemoRole: username => {
      const chosenUser = DEMO_USERS.find(u => u.username === username) || DEMO_USERS[1]
      setAuthState(prev => ({ ...prev, user: chosenUser }))
    },

    resetDemo: () => {
      const fresh = createDemoState()
      try {
        localStorage.setItem(DEMO_FLAG_KEY, '1')
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(fresh))
      } catch {}
      setDemoOffline(false)
      setPendingQueue([])
      setAuthState({ ...fresh, loading: false, error: null, offlineHydrated: false })
    },

    login: async (username, password) => {
      const cleanUser = (username || '').trim().toLowerCase()
      const cleanPass = String(password || '')

      // 1. Built-in demo quick accounts
      if (['owner', 'manager', 'captain'].includes(cleanUser) && cleanPass === 'password123') {
        return x.enterDemo(cleanUser)
      }

      // 2. Check custom staff/fisherman/captain accounts created in Demo/local workspace
      let savedDemo = null
      try {
        const raw = localStorage.getItem(DEMO_STORAGE_KEY)
        if (raw) savedDemo = JSON.parse(raw)
      } catch {}
      const demoPool = savedDemo && savedDemo.branchData ? savedDemo : null
      if (demoPool && Array.isArray(demoPool.staff)) {
        const matched = demoPool.staff.find(st => (st.username || '').trim().toLowerCase() === cleanUser)
        if (matched) {
          const validPin = matched.pinHash ? matched.pinHash === H(cleanPass) : cleanPass === 'password123'
          if (validPin) {
            if (matched.active === false) {
              throw new Error('Account is disabled. Please contact your Manager or Owner.')
            }
            const nextState = { ...demoPool, user: matched, loading: false, error: null, offlineHydrated: false }
            try {
              localStorage.setItem(DEMO_FLAG_KEY, '1')
              localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(nextState))
            } catch {}
            setIsDemo(true)
            setAuthState(nextState)
            return { user: matched }
          }
        }
      }

      // 3. Real backend authentication
      try {
        const data = await api.login(cleanUser, cleanPass)
        const boot = await api.bootstrap()
        const branches = boot.branches || []
        const activeBranchId = branches[0]?.id || null
        const branchData = {}
        branches.forEach(b => { if (b.state) branchData[b.id] = b.state; if (b.version) api.saveVersion(b.id, b.version) })
        const hydratedStaff = mergeStaffVesselMeta(boot.staff || [])
        const hydratedUser = mergeStaffVesselMeta([boot.user])[0] || boot.user
        setIsDemo(false)
        try { localStorage.removeItem(DEMO_FLAG_KEY) } catch {}
        setAuthState({
          loading: false, error: null, offlineHydrated: false,
          user: hydratedUser, tenant: boot.tenant,
          staff: hydratedStaff, branches,
          activeBranchId, branchData,
        })
        return { ...data, user: hydratedUser }
      } catch (err) {
        if (api.isLikelyNetworkError(err)) {
          const cached = loadCachedSession()
          const cachedUser = cached?.staff?.find(st => (st.username || '').trim().toLowerCase() === cleanUser)
          if (cached && cachedUser && cachedUser.pinHash === H(cleanPass) && cachedUser.active !== false) {
            const nextState = {
              loading: false, error: null, offlineHydrated: true,
              user: cachedUser, tenant: cached.tenant,
              staff: cached.staff || [], branches: cached.branches || [],
              activeBranchId: cached.activeBranchId || cached.branches?.[0]?.id || null,
              branchData: cached.branchData || {},
            }
            setAuthState(nextState)
            return { user: cachedUser }
          }
          throw new Error('Unable to reach server. Check your internet connection or demo credentials.')
        }
        throw err
      }
    },

    logout: async () => {
      await api.logout()
      clearCachedSession()
      try { localStorage.removeItem(DEMO_FLAG_KEY) } catch {}
      setIsDemo(false)
      setDemoOffline(false)
      setPendingQueue([])
      setAuthState({ loading: false, error: null, offlineHydrated: false, user: null, tenant: null, staff: [], branches: [], activeBranchId: null, branchData: {} })
    },

    register: async (form) => {
      const data = await api.register(form)
      const boot = await api.bootstrap()
      const branches = boot.branches || []
      const branchData = {}
      branches.forEach(b => { if (b.state) branchData[b.id] = b.state })
      setIsDemo(false)
      setAuthState({
        loading: false, error: null, offlineHydrated: false,
        user: boot.user, tenant: boot.tenant,
        staff: boot.staff || [], branches,
        activeBranchId: branches[0]?.id || null, branchData,
      })
      return data
    },

    switchBranch: async (branchId) => {
      setAuthState(prev => ({ ...prev, activeBranchId: branchId }))
      if (!isDemo && !authState.branchData[branchId] && navigator.onLine !== false) {
        try {
          const bs = await api.getBranchState(branchId)
          setBranchData(branchId, bs.state || {})
        } catch {
          // keep cached state if offline
        }
      }
    },

    addBranch: async (name, region) => {
      if (isDemo) {
        const newBr = { id: uid('br_'), name, region, version: 1 }
        const freshState = createDemoState().branchData.br_mwanza
        setAuthState(prev => ({
          ...prev,
          branches: [...prev.branches, newBr],
          tenant: prev.tenant ? { ...prev.tenant, branches: [...(prev.tenant.branches || []), { ...newBr, data: freshState }] } : prev.tenant,
          branchData: { ...prev.branchData, [newBr.id]: freshState },
        }))
        return newBr
      }
      const bs = await api.post('/api/v1/branches', { name, region, state: {} })
      setAuthState(prev => ({
        ...prev,
        branches: [...prev.branches, { id: bs.id, name: bs.name, region: bs.region, version: bs.version }],
        branchData: { ...prev.branchData, [bs.id]: bs.state || {} }
      }))
      return bs
    },

    refreshSession: isDemo ? () => Promise.resolve() : refreshFromServer,
  }

  // ── Branch actions (a.*) ─────────────────────────────────────────────────────
  const a = {

    // ── Season ────────────────────────────────────────────────────────────────
    setActiveSeason: seasonId => queueOrRun({
      op: 'setActiveSeason',
      label: 'Switch active season',
      payload: { seasonId },
      applyLocal: cur => ({ ...cur, activeSeasonId: seasonId }),
      runOnline: async () => {
        patchBranchData(bid, { activeSeasonId: seasonId })
        return api.setActiveSeason(bid, seasonId)
      },
    }),

    addSeason: d => {
      const tempId = uid('sea_')
      return queueOrRun({
        op: 'addSeason',
        label: `Create season ${d.name || ''}`,
        payload: d,
        tempId,
        applyLocal: cur => ({
          ...cur,
          seasons: [{ id: tempId, ...d, offlinePending: true }, ...(cur.seasons || [])],
        }),
        runOnline: async () => {
          const r = await api.addSeason(bid, d)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, seasons: [r.season, ...(cur.seasons || [])] } } }
          })
          return r
        },
      })
    },

    // ── Suppliers ─────────────────────────────────────────────────────────────
    addSup: async d => {
      const tempId = uid('sup_')
      const tempNo = `SUP-OFF-${String(Date.now()).slice(-3)}`
      const res = await queueOrRun({
        op: 'addSup',
        label: `Register supplier ${d.name || ''}`,
        payload: d,
        tempId,
        applyLocal: cur => ({
          branchPatch: {
            suppliers: [...(cur.suppliers || []), { id: tempId, no: tempNo, ...d, offlinePending: true }],
          },
          result: { itemId: tempId },
        }),
        runOnline: async () => {
          const r = await api.createCollectionItem(bid, 'suppliers', d)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, suppliers: [...(cur.suppliers || []), r.item] } } }
          })
          return { itemId: r.item?.id }
        },
      })
      return res?.itemId || tempId
    },

    addCus: d => {
      const tempId = uid('cus_')
      return queueOrRun({
        op: 'addCus',
        label: `Register buyer ${d.name || ''}`,
        payload: d,
        tempId,
        applyLocal: cur => ({
          ...cur,
          customers: [...(cur.customers || []), { id: tempId, ...d, offlinePending: true }],
        }),
        runOnline: async () => {
          const r = await api.createCollectionItem(bid, 'customers', d)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, customers: [...(cur.customers || []), r.item] } } }
          })
        },
      })
    },

    // ── Procurement ───────────────────────────────────────────────────────────
    buy: async d => {
      const payload = {
        supplier_id: d.sup,
        source_type: d.sourceType || 'independent',
        boat_id: d.boatId || '',
        fisherman_id: d.fishermanId || '',
        fisherman_name: d.fishermanName || '',
        species: d.sp,
        grade: normalizeGrade(d.grade || 'Large'),
        kg: +d.kg || 0,
        price_per_kg: +d.price || 0,
        site: d.site,
        warehouse: d.wh || '',
        paid_now: +d.paid || 0,
        fuel_deducted: +d.fuelDeducted || 0,
        maint_deducted: +d.maintDeducted || 0,
        payment_method: d.method || 'Cash Voucher',
        notes: d.notes || '',
      }
      const tempId = uid('bat_')
      const purNo = 'PUR-OFF-' + String(Date.now()).slice(-4)
      const batNo = 'BAT-OFF-' + String(Date.now()).slice(-4)
      const syntheticBatch = {
        id: tempId,
        no: batNo,
        pur: purNo,
        sup: d.sup,
        sp: d.sp,
        grade: normalizeGrade(d.grade || 'Large'),
        kg: +d.kg || 0,
        rem: +d.kg || 0,
        rej: 0,
        price: +d.price || 0,
        site: d.site,
        wh: d.wh || COLD_ROOMS[0],
        date: today(),
        at: nowL(),
        st: 'pending',
        ded: (+d.fuelDeducted || 0) + (+d.maintDeducted || 0),
        notes: d.notes || '',
        offlinePending: true,
      }
      const syntheticPayment = (+d.paid || 0) > 0 ? {
        id: uid('pay_'),
        no: 'PAY-OFF-' + String(Date.now()).slice(-4),
        sup: d.sup,
        pur: purNo,
        amt: +d.paid,
        m: d.method || 'Cash Voucher',
        date: today(),
        offlinePending: true,
      } : null
      const syntheticSettlement = ((+d.fuelDeducted || 0) + (+d.maintDeducted || 0)) > 0 ? {
        id: uid('set_'),
        no: 'SET-OFF-' + String(Date.now()).slice(-4),
        supId: d.sup,
        purId: purNo,
        fuelDeducted: +d.fuelDeducted || 0,
        maintDeducted: +d.maintDeducted || 0,
        date: today(),
        offlinePending: true,
      } : null

      return queueOrRun({
        op: 'buy',
        label: `Fish purchase ${d.sp} (${d.kg} kg)`,
        payload,
        tempId,
        applyLocal: cur => ({
          branchPatch: {
            batches: [syntheticBatch, ...(cur.batches || [])],
            pays: syntheticPayment ? [syntheticPayment, ...(cur.pays || [])] : (cur.pays || []),
            settlements: syntheticSettlement ? [syntheticSettlement, ...(cur.settlements || [])] : (cur.settlements || []),
          },
          result: { batch: syntheticBatch, payment: syntheticPayment, settlement: syntheticSettlement },
        }),
        runOnline: async () => {
          const r = await api.recordPurchase(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return {
              ...prev,
              branchData: {
                ...prev.branchData,
                [bid]: {
                  ...cur,
                  batches:     [r.batch,       ...(cur.batches     || [])],
                  settlements: r.settlement ? [r.settlement, ...(cur.settlements || [])] : (cur.settlements || []),
                  pays:        r.payment    ? [r.payment,    ...(cur.pays        || [])] : (cur.pays        || []),
                },
              },
            }
          })
          if (r.version) api.saveVersion(bid, r.version)
          return r
        },
      })
    },

    inspect: (id, acc, temp, reason) => queueOrRun({
      op: 'inspect',
      label: `QC inspect batch (${acc} kg)`,
      payload: { id, data: { accepted_kg: acc, temperature_c: temp, reason: reason || '' } },
      applyLocal: cur => ({
        ...cur,
        batches: (cur.batches || []).map(b => b.id !== id ? b : { ...b, rem: acc, rej: b.kg - acc, temp, reason, st: acc > 0 ? 'accepted' : 'rejected', offlinePending: true }),
      }),
      runOnline: () => mutation(
        d => ({ ...d, batches: d.batches.map(b => b.id !== id ? b : { ...b, rem: acc, rej: b.kg - acc, temp, reason, st: acc > 0 ? 'accepted' : 'rejected' }) }),
        () => api.inspectBatch(bid, id, { accepted_kg: acc, temperature_c: temp, reason: reason || '' })
      ),
    }),

    transfer: (id, to) => queueOrRun({
      op: 'transfer',
      label: `Transfer batch to ${to}`,
      payload: { id, to },
      applyLocal: cur => ({
        ...cur,
        batches: (cur.batches || []).map(b => b.id !== id ? b : { ...b, wh: to, offlinePending: true }),
      }),
      runOnline: () => mutation(
        d => ({ ...d, batches: d.batches.map(b => b.id !== id ? b : { ...b, wh: to }) }),
        () => api.transferBatch(bid, id, to)
      ),
    }),

    waste: (id, kg, why) => queueOrRun({
      op: 'waste',
      label: `Log spoilage (${kg} kg)`,
      payload: { id, kg, why: why || '' },
      applyLocal: cur => ({
        ...cur,
        batches: (cur.batches || []).map(b => b.id !== id ? b : { ...b, rem: Math.max(0, b.rem - kg), waste: (b.waste || 0) + kg, offlinePending: true }),
      }),
      runOnline: () => mutation(
        d => ({ ...d, batches: d.batches.map(b => b.id !== id ? b : { ...b, rem: b.rem - kg, waste: (b.waste || 0) + kg }) }),
        () => api.recordWaste(bid, id, kg, why || '')
      ),
    }),

    // ── Payments ──────────────────────────────────────────────────────────────
    pay: (sup, amt, m, pur = '') => queueOrRun({
      op: 'pay',
      label: `Supplier payment (${amt} TZS)`,
      payload: { supplier_id: sup, amount: amt, method: m, pur },
      applyLocal: cur => ({
        ...cur,
        pays: [{ id: uid('pay_'), no: 'PAY-OFF-' + String(Date.now()).slice(-4), sup, pur, amt: +amt, m, date: today(), offlinePending: true }, ...(cur.pays || [])],
      }),
      runOnline: async () => {
        const r = await api.paySupplier(bid, { supplier_id: sup, amount: amt, method: m })
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, pays: [r.payment, ...(cur.pays || [])] } } }
        })
      },
    }),

    // ── Sales ─────────────────────────────────────────────────────────────────
    sell: async d => {
      const tempId = uid('sale_')
      const payload = {
        customer_id: d.cus, species: d.sp, grade: normalizeGrade(d.grade || 'Large'),
        kg: +d.kg || 0, price_per_kg: +d.price || 0, paid_now: +d.paid || 0,
      }
      const syntheticSale = {
        id: tempId,
        no: 'INV-OFF-' + String(Date.now()).slice(-4),
        cus: d.cus,
        sp: d.sp,
        grade: normalizeGrade(d.grade || 'Large'),
        kg: +d.kg || 0,
        price: +d.price || 0,
        paid: +d.paid || 0,
        date: today(),
        alloc: [],
        dis: { st: 'Transit', veh: 'Cold Truck', drv: 'Assigned Driver' },
        offlinePending: true,
      }
      const res = await queueOrRun({
        op: 'sell',
        label: `Industry sale ${d.sp} (${d.kg} kg)`,
        payload,
        tempId,
        applyLocal: cur => ({
          branchPatch: {
            sales: [syntheticSale, ...(cur.sales || [])],
          },
          result: { sale: syntheticSale },
        }),
        runOnline: async () => {
          const r = await api.recordSale(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, sales: [r.sale, ...(cur.sales || [])] } } }
          })
          return { sale: r.sale }
        },
      })
      return res?.sale || syntheticSale
    },

    receive: (id, amt) => queueOrRun({
      op: 'receive',
      label: `Receive sale payment (${amt} TZS)`,
      payload: { id, amt, method: 'Bank RTGS' },
      applyLocal: cur => ({
        ...cur,
        sales: (cur.sales || []).map(x => x.id !== id ? x : { ...x, paid: (x.paid || 0) + amt, offlinePending: true }),
      }),
      runOnline: () => mutation(
        d => ({ ...d, sales: d.sales.map(x => x.id !== id ? x : { ...x, paid: x.paid + amt }) }),
        () => api.receiveSalePayment(bid, id, amt, 'Bank RTGS')
      ),
    }),

    dispatch: (id, dis) => queueOrRun({
      op: 'dispatch',
      label: `Dispatch order ${dis.veh || ''}`,
      payload: { id, data: { vehicle: dis.veh, driver: dis.drv, status: dis.st, temperature: dis.temp || '2.0°C' } },
      applyLocal: cur => ({
        ...cur,
        sales: (cur.sales || []).map(x => x.id !== id ? x : { ...x, dis, offlinePending: true }),
      }),
      runOnline: () => mutation(
        d => ({ ...d, sales: d.sales.map(x => x.id !== id ? x : { ...x, dis }) }),
        () => api.dispatchSale(bid, id, { vehicle: dis.veh, driver: dis.drv, status: dis.st, temperature: dis.temp || '2.0°C' })
      ),
    }),

    // ── Expenses, Compliance, Transport ───────────────────────────────────────
    addExp: d => queueOrRun({
      op: 'addExp',
      label: `Log expense (${d.cat})`,
      payload: { category: d.cat, amount: d.amt, description: d.desc || '', date: d.date || today() },
      applyLocal: cur => ({
        ...cur,
        exps: [{ id: uid('e'), date: today(), ...d, offlinePending: true }, ...(cur.exps || [])],
      }),
      runOnline: () => mutation(
        dt => ({ ...dt, exps: [{ id: uid('e'), date: today(), ...d }, ...(dt.exps || [])] }),
        () => api.recordExpense(bid, { category: d.cat, amount: d.amt, description: d.desc || '', date: d.date || today() })
      ),
    }),

    addComp: d => queueOrRun({
      op: 'addComp',
      label: `Add permit ${d.ref || ''}`,
      payload: { permit_type: d.type, reference: d.ref, authority: d.who, expiry_date: d.exp },
      applyLocal: cur => ({
        ...cur,
        comp: [{ id: uid('k'), ...d, offlinePending: true }, ...(cur.comp || [])],
      }),
      runOnline: () => mutation(
        dt => ({ ...dt, comp: [{ id: uid('k'), ...d }, ...(dt.comp || [])] }),
        () => api.addPermit(bid, { permit_type: d.type, reference: d.ref, authority: d.who, expiry_date: d.exp })
      ),
    }),

    addTrip: d => queueOrRun({
      op: 'addTrip',
      label: `Log trip (${d.from} -> ${d.to})`,
      payload: {
        trip_type: d.type,
        mode: d.mode,
        from_location: d.from,
        to_location: d.to,
        cost: d.cost,
        kg: +d.kg || 0,
        price_per_kg: +d.pricePerKg || 0,
        species: d.species || '',
        vehicle: d.veh || '',
        temperature: d.temp || '',
        sale_ref: d.ref || '',
        method: d.method || 'CRDB / NMB Bank',
        notes: d.notes || '',
      },
      applyLocal: cur => ({
        ...cur,
        trips: [{ id: uid('t'), ...d, offlinePending: true }, ...(cur.trips || [])],
      }),
      runOnline: () => mutation(
        dt => ({ ...dt, trips: [{ id: uid('t'), ...d }, ...(dt.trips || [])] }),
        () => api.recordTrip(bid, {
          trip_type: d.type,
          mode: d.mode,
          from_location: d.from,
          to_location: d.to,
          cost: d.cost,
          kg: +d.kg || 0,
          price_per_kg: +d.pricePerKg || 0,
          species: d.species || '',
          vehicle: d.veh || '',
          temperature: d.temp || '',
          sale_ref: d.ref || '',
          method: d.method || 'CRDB / NMB Bank',
          notes: d.notes || '',
        })
      ),
    }),

    // ── Fuel (One shared transaction, optionally linked to trip & incident) ─
    issueFuel: d => {
      const issueId = uid('fi_')
      const issueNo = 'FUEL-2026-' + String(Math.floor(10000 + Math.random() * 89999))
      return queueOrRun({
        op: 'issueFuel',
        label: `Issue fuel (${d.litres} L)`,
        payload: {
          supplier_id: d.supId, boat_id: d.boatId, tank_id: d.tankId,
          trip_id: d.tripId || '', incident_id: d.incidentId || '', assistance_id: d.assistanceId || '',
          litres: d.litres, price_per_litre: d.price, paid_now: +d.paid || 0,
          arrangement: d.arrangement || 'Partial', notes: d.notes || '',
        },
        applyLocal: (cur, _prev, asDeliveredDemo) => {
          const tank = (cur.fuelTanks || []).find(t => t.id === d.tankId)
          const issue = {
            id: issueId,
            no: asDeliveredDemo ? issueNo : 'FUL-OFF-' + String(Date.now()).slice(-4),
            date: today(),
            supId: d.supId,
            boatId: d.boatId,
            tripId: d.tripId || '',
            incidentId: d.incidentId || '',
            assistanceId: d.assistanceId || '',
            tankId: d.tankId,
            fuel: tank?.fuel || 'Petrol',
            litres: +d.litres || 0,
            price: +d.price || 0,
            total: (+d.litres || 0) * (+d.price || 0),
            paid: +d.paid || 0,
            arrangement: d.arrangement || 'Partial',
            notes: d.notes || '',
            offlinePending: !asDeliveredDemo,
          }
          const nextBoats = (cur.boats || []).map(b => b.id !== d.boatId ? b : {
            ...b,
            estimatedFuelL: Math.min(b.fuelTankCapacityL || 150, (b.estimatedFuelL || 0) + (+d.litres || 0)),
          })
          const nextAssistance = d.assistanceId
            ? (cur.assistanceActions || []).map(ast => ast.id !== d.assistanceId ? ast : {
                ...ast,
                fuelIssueIds: [...(ast.fuelIssueIds || []), issue.id],
              })
            : (cur.assistanceActions || [])
          const nextIncidents = d.incidentId
            ? (cur.safetyIncidents || []).map(inc => inc.id !== d.incidentId ? inc : {
                ...inc,
                timeline: [
                  ...(inc.timeline || []),
                  {
                    at: new Date().toISOString(),
                    by: _prev?.user?.name || 'Fuel Officer',
                    action: `Fuel Issued · ${issue.no} (${d.litres}L)`,
                    note: `Recorded via Fuel Management (${d.arrangement || 'Partial'})${d.notes ? ` · ${d.notes}` : ''}`,
                  },
                ],
              })
            : (cur.safetyIncidents || [])
          return {
            branchPatch: {
              fuelIssues: [issue, ...(cur.fuelIssues || [])],
              fuelTanks: (cur.fuelTanks || []).map(t => t.id === d.tankId ? { ...t, current: Math.max(0, (t.current || 0) - d.litres) } : t),
              boats: nextBoats,
              assistanceActions: nextAssistance,
              safetyIncidents: nextIncidents,
            },
            result: { issue },
          }
        },
        runOnline: async () => {
          const r = await api.issueFuel(bid, {
            supplier_id: d.supId, boat_id: d.boatId, tank_id: d.tankId,
            litres: d.litres, price_per_litre: d.price, paid_now: +d.paid || 0,
            arrangement: d.arrangement || 'Partial', notes: d.notes || '',
          })
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: {
              ...cur,
              fuelIssues: [r.issue, ...(cur.fuelIssues || [])],
              fuelTanks: (cur.fuelTanks || []).map(t => t.id === d.tankId ? { ...t, current: Math.max(0, (t.current || 0) - d.litres) } : t),
            } } }
          })
        },
      })
    },

    receiveFuel: d => queueOrRun({
      op: 'receiveFuel',
      label: `Restock fuel (${d.litres} L)`,
      payload: {
        tank_id: d.tankId, fuel_type: d.fuel, litres: d.litres,
        cost_per_litre: d.costPerL, fuel_supplier_name: d.supName || '',
        doc_ref: d.docRef || '', status: 'Paid',
      },
      applyLocal: cur => ({
        ...cur,
        fuelPurchases: [{
          id: uid('fp_'), date: today(), tankId: d.tankId, fuel: d.fuel,
          litres: +d.litres, costPerL: +d.costPerL, supName: d.supName || '',
          docRef: d.docRef || '', total: (+d.litres || 0) * (+d.costPerL || 0), offlinePending: true,
        }, ...(cur.fuelPurchases || [])],
        fuelTanks: (cur.fuelTanks || []).map(t => t.id === d.tankId ? { ...t, current: (t.current || 0) + (+d.litres || 0) } : t),
      }),
      runOnline: async () => {
        const r = await api.receiveFuel(bid, {
          tank_id: d.tankId, fuel_type: d.fuel, litres: d.litres,
          cost_per_litre: d.costPerL, fuel_supplier_name: d.supName || '',
          doc_ref: d.docRef || '', status: 'Paid',
        })
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: {
            ...cur,
            fuelPurchases: [r.purchase, ...(cur.fuelPurchases || [])],
            fuelTanks: (cur.fuelTanks || []).map(t => t.id === d.tankId ? { ...t, current: r.tank_current ?? (t.current || 0) + d.litres } : t),
          } } }
        })
      },
    }),

    payFuelDebt: (supId, amt, m, notes = '') => queueOrRun({
      op: 'payFuelDebt',
      label: `Pay fuel debt (${amt} TZS)`,
      payload: { supplier_id: supId, amount: amt, method: m, notes },
      applyLocal: cur => ({
        ...cur,
        fuelPayments: [{ id: uid('fpay_'), supId, amt: +amt, m, notes, date: today(), offlinePending: true }, ...(cur.fuelPayments || [])],
      }),
      runOnline: async () => {
        const r = await api.payFuelDebt(bid, { supplier_id: supId, amount: amt, method: m, notes })
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, fuelPayments: [r.payment, ...(cur.fuelPayments || [])] } } }
        })
      },
    }),

    // ── Maintenance ───────────────────────────────────────────────────────────
    addWorkOrder: d => {
      const tempId = uid('wo_')
      const payload = {
        boat_id: d.boatId, supplier_id: d.supId || 'company',
        incident_id: d.incidentId || '', assistance_id: d.assistanceId || '',
        title: d.title, fault: d.fault || '', mechanic: d.mechanic || '',
        arrangement: d.arrangement || 'Company-paid',
        parts: (d.parts || []).map(p => ({ part_id: p.partId, name: p.name, qty: p.qty, cost: p.cost })),
        parts_cost: d.partsCost || 0, labor_cost: d.laborCost || 0, other_cost: d.otherCost || 0,
        notes: d.notes || '',
      }
      return queueOrRun({
        op: 'addWorkOrder',
        label: `Work order: ${d.title}`,
        payload,
        tempId,
        applyLocal: (cur, _prev, asDeliveredDemo) => {
          const wo = {
            id: tempId,
            no: (asDeliveredDemo ? 'WO-' : 'WO-OFF-') + String(Date.now()).slice(-4),
            date: today(),
            boatId: d.boatId,
            supId: d.supId || 'company',
            incidentId: d.incidentId || '',
            assistanceId: d.assistanceId || '',
            title: d.title,
            fault: d.fault || '',
            mechanic: d.mechanic || '',
            arrangement: d.arrangement || 'Company-paid',
            parts: d.parts || [],
            partsCost: d.partsCost || 0,
            laborCost: d.laborCost || 0,
            totalCost: (d.partsCost || 0) + (d.laborCost || 0) + (d.otherCost || 0),
            status: 'Reported',
            offlinePending: !asDeliveredDemo,
          }
          const nextAssistance = d.assistanceId
            ? (cur.assistanceActions || []).map(ast => ast.id !== d.assistanceId ? ast : {
                ...ast,
                workOrderIds: [...(ast.workOrderIds || []), wo.id],
              })
            : (cur.assistanceActions || [])
          const nextIncidents = d.incidentId
            ? (cur.safetyIncidents || []).map(inc => inc.id !== d.incidentId ? inc : {
                ...inc,
                timeline: [
                  ...(inc.timeline || []),
                  {
                    at: new Date().toISOString(),
                    by: _prev?.user?.name || 'Operations Officer',
                    action: `Work Order Logged · ${wo.no}`,
                    note: `${d.title} (${d.mechanic || 'Workshop'})`,
                  },
                ],
              })
            : (cur.safetyIncidents || [])
          return {
            ...cur,
            maintenanceOrders: [wo, ...(cur.maintenanceOrders || [])],
            assistanceActions: nextAssistance,
            safetyIncidents: nextIncidents,
          }
        },
        runOnline: async () => {
          const r = await api.createWorkOrder(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, maintenanceOrders: [r.work_order, ...(cur.maintenanceOrders || [])] } } }
          })
        },
      })
    },

    updateWorkOrder: (id, d) => queueOrRun({
      op: 'updateWorkOrder',
      label: `Update work order status (${d.status || 'In Progress'})`,
      payload: { id, status: d.status || 'In Progress' },
      applyLocal: cur => ({
        ...cur,
        maintenanceOrders: (cur.maintenanceOrders || []).map(w => w.id !== id ? w : { ...w, ...d, offlinePending: true }),
      }),
      runOnline: () => mutation(
        dt => ({ ...dt, maintenanceOrders: dt.maintenanceOrders.map(w => w.id !== id ? w : { ...w, ...d }) }),
        () => api.updateWorkOrderStatus(bid, id, d.status || 'In Progress')
      ),
    }),

    addSparePart: d => queueOrRun({
      op: 'addSparePart',
      label: `Register spare part ${d.name || ''}`,
      payload: d,
      applyLocal: cur => ({
        ...cur,
        spareParts: [{ id: uid('sp_'), ...d, offlinePending: true }, ...(cur.spareParts || [])],
      }),
      runOnline: async () => {
        await api.createCollectionItem(bid, 'spareParts', d)
        const r = await api.listCollection(bid, 'spareParts')
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, spareParts: r.items || [] } } }
        })
      },
    }),

    addBoat: d => {
      const tempId = uid('boat_')
      return queueOrRun({
        op: 'addBoat',
        label: `Register vessel ${d.name || ''}`,
        payload: d,
        tempId,
        applyLocal: cur => ({
          ...cur,
          boats: [...(cur.boats || []), { id: tempId, ...d, offlinePending: true }],
        }),
        runOnline: async () => {
          const r = await api.createCollectionItem(bid, 'boats', d)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, boats: [...(cur.boats || []), r.item] } } }
          })
        },
      })
    },

    updateBoat: (id, d) => queueOrRun({
      op: 'updateBoat',
      label: 'Update boat specs',
      payload: { id, patch: d },
      applyLocal: cur => ({
        ...cur,
        boats: (cur.boats || []).map(b => b.id !== id ? b : { ...b, ...d, offlinePending: true }),
      }),
      runOnline: () => mutation(
        dt => ({ ...dt, boats: dt.boats.map(b => b.id !== id ? b : { ...b, ...d }) }),
        () => api.patchCollectionItem(bid, 'boats', id, d)
      ),
    }),

    // ── Gear ─────────────────────────────────────────────────────────────────
    addGearItem: d => queueOrRun({
      op: 'addGearItem',
      label: `Add gear item ${d.name || ''}`,
      payload: d,
      applyLocal: cur => ({
        ...cur,
        gearItems: [...(cur.gearItems || []), { id: uid('gr_'), ...d, offlinePending: true }],
      }),
      runOnline: async () => {
        const r = await api.createCollectionItem(bid, 'gearItems', d)
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, gearItems: [...(cur.gearItems || []), r.item] } } }
        })
      },
    }),

    issueGear: d => {
      const payload = {
        supplier_id: d.supId, boat_id: d.boatId,
        arrangement: d.arrangement || 'Fisherman-recoverable (Credit)',
        items: (d.items || []).map(i => ({ item_id: i.itemId, quantity: i.qty })),
        notes: d.notes || '',
      }
      return queueOrRun({
        op: 'issueGear',
        label: 'Issue fishing gear',
        payload,
        applyLocal: cur => ({
          ...cur,
          gearIssues: [{
            id: uid('gi_'), no: 'GR-OFF-' + String(Date.now()).slice(-4), date: today(),
            supId: d.supId, boatId: d.boatId, items: d.items || [],
            status: 'Issued', offlinePending: true,
          }, ...(cur.gearIssues || [])],
        }),
        runOnline: async () => {
          const r = await api.issueGear(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, gearIssues: [r.issue, ...(cur.gearIssues || [])] } } }
          })
        },
      })
    },

    returnGear: (issueId, d) => {
      const data = {
        returned_condition: d.returnedCondition || 'Good',
        returned_qty: d.returnedQty || 0,
        restock: d.restock !== false,
        liability_action: d.liabilityAction || 'Credit / Clear Fisherman Debt',
        return_notes: d.returnNotes || '',
      }
      return queueOrRun({
        op: 'returnGear',
        label: 'Reconcile returned gear',
        payload: { issueId, data },
        applyLocal: cur => ({
          ...cur,
          gearIssues: (cur.gearIssues || []).map(g => g.id !== issueId ? g : {
            ...g, status: 'Returned & Reconciled', returnedQty: d.returnedQty, returnedCondition: d.returnedCondition, offlinePending: true,
          }),
        }),
        runOnline: async () => {
          await api.returnGear(bid, issueId, data)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: {
              ...cur,
              gearIssues: (cur.gearIssues || []).map(g => g.id !== issueId ? g : { ...g, status: 'Returned & Reconciled', returnedQty: d.returnedQty, returnedCondition: d.returnedCondition }),
            } } }
          })
        },
      })
    },

    // ── Catering ─────────────────────────────────────────────────────────────
    addCook: d => queueOrRun({
      op: 'addCook',
      label: `Add camp cook ${d.name || ''}`,
      payload: d,
      applyLocal: cur => ({
        ...cur,
        cateringCooks: [...(cur.cateringCooks || []), { id: uid('ck_'), ...d, offlinePending: true }],
      }),
      runOnline: async () => {
        const r = await api.createCollectionItem(bid, 'cateringCooks', d)
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, cateringCooks: [...(cur.cateringCooks || []), r.item] } } }
        })
      },
    }),

    issueCookAdvance: d => {
      const payload = {
        cook_id: d.cookId, amount: d.amountIssued, purpose: d.purpose || '',
        allocated_boats: d.allocatedBoats || [],
      }
      return queueOrRun({
        op: 'issueCookAdvance',
        label: `Issue cook float (${d.amountIssued} TZS)`,
        payload,
        applyLocal: cur => ({
          ...cur,
          cookAdvances: [{ id: uid('ca_'), date: today(), cookId: d.cookId, amountIssued: d.amountIssued, purpose: d.purpose || '', offlinePending: true }, ...(cur.cookAdvances || [])],
        }),
        runOnline: async () => {
          const r = await api.issueCookAdvance(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, cookAdvances: [r.advance, ...(cur.cookAdvances || [])] } } }
          })
        },
      })
    },

    recordCateringExpense: d => {
      const payload = {
        cook_id: d.cookId, advance_ref: d.advanceRef || '',
        total_spent: d.totalSpent, meal_type: d.mealType || 'Lunch & Supper',
        crew_size: d.crewSize || 0, meals_count: d.mealsCount || 0,
        money_returned: d.moneyReturned || 0,
        arrangement: d.arrangement || 'Fisherman-recoverable (Catch Deduction)',
        notes: d.notes || '',
        boat_allocations: (d.boatAllocations || []).map(a => ({
          boat_id: a.boatId, supplier_id: a.supId || '', cost: a.cost, recoverable: a.recoverable
        })),
      }
      return queueOrRun({
        op: 'recordCateringExpense',
        label: `Catering expense (${d.totalSpent} TZS)`,
        payload,
        applyLocal: cur => ({
          ...cur,
          cateringExpenses: [{ id: uid('ce_'), date: today(), cookId: d.cookId, totalSpent: d.totalSpent, mealType: d.mealType || 'Lunch & Supper', offlinePending: true }, ...(cur.cateringExpenses || [])],
        }),
        runOnline: async () => {
          const r = await api.recordCateringExpense(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, cateringExpenses: [r.expense, ...(cur.cateringExpenses || [])] } } }
          })
        },
      })
    },

    // ── Cash Advances ─────────────────────────────────────────────────────────
    requestAdvance: d => {
      const payload = {
        supplier_id: d.supId, boat_id: d.boatId,
        amount: d.amount, category: d.category || 'Daily Matumizi',
        purpose: d.purpose || '', method: d.method || 'Cash', phone: d.phone || '',
        classification: d.classification || 'Fisherman-recoverable',
      }
      return queueOrRun({
        op: 'requestAdvance',
        label: `Request advance (${d.amount} TZS)`,
        payload,
        applyLocal: cur => ({
          ...cur,
          advances: [{ id: uid('adv_'), date: today(), supId: d.supId, boatId: d.boatId, amount: d.amount, category: d.category || 'Daily Matumizi', status: 'Pending', offlinePending: true }, ...(cur.advances || [])],
        }),
        runOnline: async () => {
          const r = await api.requestAdvance(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, advances: [r.advance, ...(cur.advances || [])] } } }
          })
        },
      })
    },

    approveAdvance: (id, status, approvedAmount) => queueOrRun({
      op: 'approveAdvance',
      label: `${status} advance`,
      payload: { id, data: { new_status: status, approved_amount: approvedAmount || undefined } },
      applyLocal: cur => ({
        ...cur,
        advances: (cur.advances || []).map(a => a.id !== id ? a : { ...a, status, offlinePending: true }),
      }),
      runOnline: async () => {
        await api.approveAdvance(bid, id, { new_status: status, approved_amount: approvedAmount || undefined })
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: {
            ...cur,
            advances: (cur.advances || []).map(a => a.id !== id ? a : { ...a, status, approvedBy: prev.user?.name || '' }),
          } } }
        })
      },
    }),

    repayAdvance: (id, amt, m) => queueOrRun({
      op: 'repayAdvance',
      label: `Repay advance (${amt} TZS)`,
      payload: { id, data: { amount: amt, method: m } },
      applyLocal: cur => ({
        ...cur,
        advances: (cur.advances || []).map(a => a.id !== id ? a : { ...a, recovered: (a.recovered || 0) + amt, offlinePending: true }),
      }),
      runOnline: async () => {
        await api.repayAdvance(bid, id, { amount: amt, method: m })
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: {
            ...cur,
            advances: (cur.advances || []).map(a => a.id !== id ? a : { ...a, recovered: (a.recovered || 0) + amt }),
          } } }
        })
      },
    }),

    // ── Boat Projects ─────────────────────────────────────────────────────────
    addBoatProject: d => {
      const tempId = uid('bp_')
      const payload = {
        name: d.name, builder: d.builder || '', builder_phone: d.builderPhone || '',
        timber_materials: d.timberMaterials || 0, labour: d.labour || 0,
        engine: d.engine || 0, equipment: d.equipment || 0,
        ownership_type: d.ownershipType || 'Company Asset',
        contractual_recoverable: d.contractualRecoverable || 0,
        repayment_terms: d.repaymentTerms || '',
        start_date: d.startDate || today(), target_completion: d.targetCompletion || '',
        stages: (d.stages || []).map(st => ({ name: st.name, cost: st.cost, status: st.status || 'Pending', date: st.date || today() })),
        notes: d.notes || '',
      }
      return queueOrRun({
        op: 'addBoatProject',
        label: `Boat project: ${d.name}`,
        payload,
        tempId,
        applyLocal: cur => ({
          ...cur,
          boatProjects: [{ id: tempId, ...d, progressPct: 0, status: 'Active', offlinePending: true }, ...(cur.boatProjects || [])],
        }),
        runOnline: async () => {
          const r = await api.createBoatProject(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, boatProjects: [r.project, ...(cur.boatProjects || [])] } } }
          })
        },
      })
    },

    updateProjectProgress: (id, pct, status) => queueOrRun({
      op: 'updateProjectProgress',
      label: `Update boat project (${pct}%)`,
      payload: { id, data: { progress_pct: pct, status } },
      applyLocal: cur => ({
        ...cur,
        boatProjects: (cur.boatProjects || []).map(p => p.id !== id ? p : { ...p, progressPct: pct, status, offlinePending: true }),
      }),
      runOnline: async () => {
        await api.updateProjectProgress(bid, id, { progress_pct: pct, status })
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: {
            ...cur,
            boatProjects: (cur.boatProjects || []).map(p => p.id !== id ? p : { ...p, progressPct: pct, status }),
          } } }
        })
      },
    }),

    addProjectPayment: (id, amt, stageName) => queueOrRun({
      op: 'addProjectPayment',
      label: `Project payment (${amt} TZS)`,
      payload: { id, data: { stage_name: stageName, amount: amt } },
      applyLocal: cur => ({
        ...cur,
        boatProjects: (cur.boatProjects || []).map(p => p.id !== id ? p : {
          ...p, paidStages: (p.paidStages || 0) + amt, balanceToPay: Math.max(0, (p.balanceToPay || 0) - amt), offlinePending: true,
        }),
      }),
      runOnline: async () => {
        await api.recordProjectPayment(bid, id, { stage_name: stageName, amount: amt })
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: {
            ...cur,
            boatProjects: (cur.boatProjects || []).map(p => p.id !== id ? p : { ...p, paidStages: (p.paidStages || 0) + amt, balanceToPay: Math.max(0, (p.balanceToPay || 0) - amt) }),
          } } }
        })
      },
    }),

    // ── Crew Management ───────────────────────────────────────────────────────
    assignBoatCrew: d => {
      const payload = {
        boat_id: d.boatId, boat_reg: d.boatReg || '', boat_name: d.boatName || '',
        supplier_id: d.supId, fisherman_name: d.fishermanName,
        position: d.position || 'Crew', account_type: d.accountType || 'Permanent',
        phone: d.phone || '', nida: d.nida || '', start_date: d.startDate || today(),
        rate_agreement: d.rateAgreement || '', notes: d.notes || '',
      }
      return queueOrRun({
        op: 'assignBoatCrew',
        label: `Assign crew: ${d.fishermanName}`,
        payload,
        applyLocal: cur => ({
          ...cur,
          boatCrewAssignments: [{ id: uid('ca_'), ...d, status: 'Active', offlinePending: true }, ...(cur.boatCrewAssignments || [])],
        }),
        runOnline: async () => {
          const r = await api.assignCrew(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, boatCrewAssignments: [r.assignment, ...(cur.boatCrewAssignments || [])] } } }
          })
        },
      })
    },

    createKibaluaEngagement: d => {
      const tempId = uid('kib_')
      const payload = {
        boat_id: d.boatId, boat_reg: d.boatReg || '', boat_name: d.boatName || '',
        fisherman_name: d.fishermanName, phone: d.phone || '',
        duration_days: d.durationDays, start_date: d.startDate, end_date: d.endDate,
        daily_rate: d.dailyRate, advance_paid: d.advancePaid || 0, notes: d.notes || '',
      }
      return queueOrRun({
        op: 'createKibaluaEngagement',
        label: `Kibalua contract: ${d.fishermanName}`,
        payload,
        tempId,
        applyLocal: cur => ({
          ...cur,
          kibaluaEngagements: [{ id: tempId, ...d, status: 'Active', offlinePending: true }, ...(cur.kibaluaEngagements || [])],
        }),
        runOnline: async () => {
          const r = await api.createKibalua(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, kibaluaEngagements: [r.engagement, ...(cur.kibaluaEngagements || [])] } } }
          })
        },
      })
    },

    completeKibaluaEngagement: (id, d) => queueOrRun({
      op: 'completeKibaluaEngagement',
      label: 'Settle Kibalua contract',
      payload: { id, data: { final_payment: d.finalPaymentPaid || 0, method: d.paymentMethod || 'Cash', notes: d.notes || '' } },
      applyLocal: cur => ({
        ...cur,
        kibaluaEngagements: (cur.kibaluaEngagements || []).map(k => k.id !== id ? k : { ...k, status: 'Completed', offlinePending: true }),
      }),
      runOnline: async () => {
        await api.settleKibalua(bid, id, { final_payment: d.finalPaymentPaid || 0, method: d.paymentMethod || 'Cash', notes: d.notes || '' })
        setAuthState(prev => {
          const cur = prev.branchData[bid] || {}
          return { ...prev, branchData: { ...prev.branchData, [bid]: {
            ...cur,
            kibaluaEngagements: (cur.kibaluaEngagements || []).map(k => k.id !== id ? k : { ...k, status: 'Completed' }),
          } } }
        })
      },
    }),

    processFishermanExit: d => {
      const payload = {
        assignment_id: d.assignmentId, last_working_date: d.lastWorkingDate,
        reason: d.reason || 'Resigned', outstanding_advances: +d.outstandingAdvances || 0,
        unreturned_gear: d.unreturnedGear || 'None',
        final_balance_due: +d.finalBalanceDue || 0, notes: d.notes || '',
      }
      return queueOrRun({
        op: 'processFishermanExit',
        label: 'Process fisherman exit',
        payload,
        applyLocal: cur => ({
          ...cur,
          fishermanExitRecords: [{ id: uid('ex_'), ...d, offlinePending: true }, ...(cur.fishermanExitRecords || [])],
          boatCrewAssignments: (cur.boatCrewAssignments || []).map(a => a.id !== d.assignmentId ? a : { ...a, status: 'Exited', endDate: d.lastWorkingDate }),
        }),
        runOnline: async () => {
          const r = await api.fishermanExit(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: {
              ...cur,
              fishermanExitRecords: [r.exit_record, ...(cur.fishermanExitRecords || [])],
              boatCrewAssignments: (cur.boatCrewAssignments || []).map(a => a.id !== d.assignmentId ? a : { ...a, status: 'Exited', endDate: d.lastWorkingDate }),
            } } }
          })
        },
      })
    },

    allocateBoatExpense: d => {
      const payload = {
        boat_id: d.boatId, boat_reg: d.boatReg || '', boat_name: d.boatName || '',
        expense_type: d.expenseType, description: d.description || '',
        total_amount: d.totalAmount, rule: d.rule || 'Equal allocation',
        crew_supplier_ids: (d.splitItems || []).map(si => si.supId),
        notes: d.notes || '',
      }
      return queueOrRun({
        op: 'allocateBoatExpense',
        label: `Allocate boat expense (${d.totalAmount} TZS)`,
        payload,
        applyLocal: cur => ({
          ...cur,
          boatExpenseAllocations: [{ id: uid('ba_'), date: today(), ...d, offlinePending: true }, ...(cur.boatExpenseAllocations || [])],
        }),
        runOnline: async () => {
          const r = await api.allocateBoatExpense(bid, payload)
          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return { ...prev, branchData: { ...prev.branchData, [bid]: { ...cur, boatExpenseAllocations: [r.allocation, ...(cur.boatExpenseAllocations || [])] } } }
          })
        },
      })
    },

    setActiveBoat: boatId => {
      patchBranchData(bid, { activeBoatId: boatId })
    },

    // ── Unified Fishing Trips ─────────────────────────────────────────────────
    startTrip: d => {
      const id = uid('trp_')
      const tripNo = 'TRP-2026-' + String(Math.floor(100 + Math.random() * 899))
      return queueOrRun({
        op: 'startTrip',
        label: `Start trip ${tripNo}`,
        payload: d,
        applyLocal: (cur, _prev, asDeliveredDemo) => {
          const boat = (cur.boats || []).find(b => b.id === d.boatId)
          const trip = {
            id,
            tripNo,
            boatId: d.boatId,
            boatCode: boat?.code || boat?.regNo || '',
            captainId: d.captainId || boat?.captainId || '',
            captainName: d.captainName || boat?.captain || '',
            landingSite: d.landingSite || boat?.landingSite || SITES[0],
            targetArea: d.targetArea || 'Lake Victoria Deep Channel',
            departedAt: new Date().toISOString(),
            expectedReturnAt: d.expectedReturnAt || new Date(Date.now() + 10 * 3600000).toISOString(),
            returnedAt: null,
            status: 'Active',
            crewCount: +d.crewCount || 4,
            fuelIssuedL: +d.fuelIssuedL || 0,
            estimatedCatchKg: 0,
            notes: d.notes || '',
            offlinePending: !asDeliveredDemo,
          }
          return {
            branchPatch: {
              boatTrips: [trip, ...(cur.boatTrips || [])],
              boats: (cur.boats || []).map(b => b.id !== d.boatId ? b : { ...b, status: 'At Sea' }),
            },
            result: { trip },
          }
        },
        runOnline: async () => ({}),
      })
    },

    endTrip: (tripId, d = {}) => queueOrRun({
      op: 'endTrip',
      label: 'Complete fishing trip',
      payload: { tripId, ...d },
      applyLocal: cur => {
        const target = (cur.boatTrips || []).find(tr => tr.id === tripId)
        return {
          ...cur,
          boatTrips: (cur.boatTrips || []).map(tr => tr.id !== tripId ? tr : {
            ...tr,
            status: 'Completed',
            returnedAt: new Date().toISOString(),
            estimatedCatchKg: +d.estimatedCatchKg || tr.estimatedCatchKg || 0,
            notes: d.notes ? `${tr.notes ? tr.notes + ' · ' : ''}${d.notes}` : tr.notes,
          }),
          boats: (cur.boats || []).map(b => b.id !== target?.boatId ? b : { ...b, status: 'Docked' }),
        }
      },
      runOnline: async () => ({}),
    }),

    // ── Location & Tracking (Immutable Historical Reports) ────────────────────
    reportLocation: d => {
      const clientEventId = d.clientEventId || uid('cli_loc_')
      const nowIso = new Date().toISOString()
      const baseReport = {
        id: uid('loc_'),
        boatId: d.boatId,
        tripId: d.tripId || null,
        lat: +d.lat,
        lng: +d.lng,
        accuracyM: +d.accuracyM || 15,
        source: d.source || 'GPS (Live)',
        capturedAt: d.capturedAt || nowIso,
        receivedAt: nowIso,
        batteryPct: d.batteryPct ?? 72,
        signalQuality: d.signalQuality || 'Strong',
        speedKnots: +d.speedKnots || 0,
        heading: +d.heading || 0,
        areaName: d.areaName || 'Lake Victoria Patrol Zone',
        reporterName: d.reporterName || '',
        syncState: 'Delivered',
        note: d.note || '',
        clientEventId,
        offlinePending: false,
      }
      return queueOrRun({
        op: 'reportLocation',
        label: `GPS ping (${d.boatCode || d.boatId})`,
        payload: { ...d, clientEventId, report: baseReport },
        applyLocal: (cur, _prev, asDeliveredDemo) => {
          const existing = (cur.locationReports || []).find(r => r.clientEventId === clientEventId)
          if (existing) return { branchPatch: {}, result: { report: existing, deduplicated: true } }
          const report = {
            ...baseReport,
            receivedAt: asDeliveredDemo ? nowIso : null,
            signalQuality: d.signalQuality || (asDeliveredDemo ? 'Strong' : 'Offline/SMS'),
            syncState: asDeliveredDemo ? 'Delivered' : 'Saved Locally',
            offlinePending: !asDeliveredDemo,
          }
          return {
            branchPatch: {
              locationReports: [report, ...(cur.locationReports || [])],
            },
            result: { report },
          }
        },
        runOnline: async () => {
          patchBranchData(bid, {
            locationReports: [baseReport, ...((branchState?.locationReports) || [])],
          })
          try {
            await api.createCollectionItem(bid, 'locationReports', baseReport)
          } catch (err) {
            if (api.isLikelyNetworkError(err)) throw err
          }
          return { report: baseReport }
        },
      })
    },

    // ── Unified Safety Incident Reporting ─────────────────────────────────────
    reportSafetyIncident: d => {
      const clientEventId = d.clientEventId || uid('cli_inc_')
      const ref = 'INC-2026-' + String(Math.floor(10000 + Math.random() * 89999))
      const nowIso = new Date().toISOString()
      const curBoats = branchState?.boats || []
      const curTrips = branchState?.boatTrips || []
      const boat = curBoats.find(b => b.id === d.boatId)
      const activeTrip = curTrips.find(tr => tr.boatId === d.boatId && (tr.status === 'Active' || tr.status === 'Overdue'))
      const reporterName = d.reporterName || authState.user?.name || boat?.captain || 'Captain'
      const isSafeCheckIn = d.type === 'safe_checkin'
      const severity = d.severity || (
        d.type === 'sos' || d.type === 'medical' ? 'Critical'
          : d.type === 'low_fuel' || d.type === 'breakdown' ? 'High'
            : d.type === 'overdue' ? 'Medium' : 'Info'
      )
      const onlineLocReport = (d.lat != null && d.lng != null) ? {
        id: uid('loc_'),
        boatId: d.boatId,
        tripId: d.tripId || activeTrip?.id || null,
        lat: +d.lat,
        lng: +d.lng,
        accuracyM: +d.accuracyM || 14,
        source: d.locationSource || 'GPS',
        capturedAt: d.capturedAt || nowIso,
        receivedAt: nowIso,
        batteryPct: d.batteryPct ?? 54,
        signalQuality: d.signalQuality || 'Strong',
        speedKnots: isSafeCheckIn ? 6.5 : 0.8,
        heading: 120,
        areaName: d.areaName || `${boat?.landingSite || 'Lake Victoria'} Sector`,
        reporterName,
        syncState: 'Delivered',
        note: `Linked to ${ref} (${d.type})`,
        clientEventId: clientEventId + '_loc',
        offlinePending: false,
      } : null
      const onlineIncident = {
        id: uid('inc_'),
        ref,
        boatId: d.boatId,
        tripId: d.tripId || activeTrip?.id || null,
        reporterId: d.reporterId || boat?.captainId || '',
        reporterName,
        type: d.type,
        severity,
        status: isSafeCheckIn ? 'Closed' : 'Reported',
        lat: d.lat != null ? +d.lat : null,
        lng: d.lng != null ? +d.lng : null,
        accuracyM: +d.accuracyM || 14,
        locationSource: d.locationSource || 'GPS',
        areaName: d.areaName || `${boat?.landingSite || 'Lake Victoria'} Sector`,
        capturedAt: d.capturedAt || nowIso,
        receivedAt: nowIso,
        syncState: 'Delivered',
        fuelRemainingL: d.fuelRemainingL !== '' && d.fuelRemainingL != null ? +d.fuelRemainingL : (boat?.estimatedFuelL ?? null),
        engineSymptoms: d.engineSymptoms || '',
        crewAffected: d.crewAffected || '',
        description: d.description || '',
        assignedManager: '',
        acknowledgedAt: null,
        acknowledgedBy: '',
        assistanceId: null,
        clientEventId,
        offlinePending: false,
        timeline: [
          {
            at: d.capturedAt || nowIso,
            by: `${reporterName} (${boat?.code || 'Vessel'})`,
            action: isSafeCheckIn ? 'Safe Check-in · Tuko salama' : `Reported · ${d.type.replace('_', ' ')}`,
            note: d.description || (onlineLocReport ? `GPS captured (${Number(d.lat).toFixed(4)}, ${Number(d.lng).toFixed(4)} · ±${onlineLocReport.accuracyM}m)` : 'Manual area report'),
          },
        ],
      }

      return queueOrRun({
        op: 'reportSafetyIncident',
        label: `Safety report (${d.type})`,
        payload: { ...d, clientEventId, incident: onlineIncident, locReport: onlineLocReport },
        applyLocal: (cur, prev, asDeliveredDemo) => {
          const existing = (cur.safetyIncidents || []).find(i => i.clientEventId === clientEventId)
          if (existing) return { branchPatch: {}, result: { incident: existing, deduplicated: true } }

          const locReport = onlineLocReport ? {
            ...onlineLocReport,
            receivedAt: asDeliveredDemo ? nowIso : null,
            signalQuality: d.signalQuality || (asDeliveredDemo ? 'Strong' : 'Offline/SMS'),
            syncState: asDeliveredDemo ? 'Delivered' : 'Saved Locally',
            offlinePending: !asDeliveredDemo,
          } : null

          const incident = {
            ...onlineIncident,
            reporterName: d.reporterName || prev?.user?.name || reporterName,
            receivedAt: asDeliveredDemo ? nowIso : null,
            syncState: asDeliveredDemo ? 'Delivered' : 'Saved Locally',
            offlinePending: !asDeliveredDemo,
          }

          const nextBoats = isSafeCheckIn
            ? (cur.boats || [])
            : (cur.boats || []).map(b => b.id !== d.boatId ? b : {
                ...b,
                status: 'Assistance Needed',
                estimatedFuelL: d.type === 'low_fuel' && d.fuelRemainingL != null ? +d.fuelRemainingL : b.estimatedFuelL,
              })

          return {
            branchPatch: {
              safetyIncidents: [incident, ...(cur.safetyIncidents || [])],
              locationReports: locReport ? [locReport, ...(cur.locationReports || [])] : (cur.locationReports || []),
              boats: nextBoats,
            },
            result: { incident, locationReport: locReport },
          }
        },
        runOnline: async () => {
          const nextBoats = isSafeCheckIn
            ? curBoats
            : curBoats.map(b => b.id !== d.boatId ? b : {
                ...b,
                status: 'Assistance Needed',
                estimatedFuelL: d.type === 'low_fuel' && d.fuelRemainingL != null ? +d.fuelRemainingL : b.estimatedFuelL,
              })
          patchBranchData(bid, {
            safetyIncidents: [onlineIncident, ...((branchState?.safetyIncidents) || [])],
            locationReports: onlineLocReport ? [onlineLocReport, ...((branchState?.locationReports) || [])] : ((branchState?.locationReports) || []),
            boats: nextBoats,
          })
          try {
            if (onlineLocReport) await api.createCollectionItem(bid, 'locationReports', onlineLocReport).catch(() => {})
            await api.createCollectionItem(bid, 'safetyIncidents', onlineIncident)
          } catch (err) {
            if (api.isLikelyNetworkError(err)) throw err
          }
          return { incident: onlineIncident, locationReport: onlineLocReport }
        },
      })
    },

    acknowledgeIncident: (incidentId, managerName) => queueOrRun({
      op: 'acknowledgeIncident',
      label: 'Acknowledge safety incident',
      payload: { incidentId, managerName },
      applyLocal: (cur, prev) => {
        const who = managerName || prev?.user?.name || 'Operations Manager'
        const nowIso = new Date().toISOString()
        return {
          ...cur,
          safetyIncidents: (cur.safetyIncidents || []).map(inc => inc.id !== incidentId ? inc : {
            ...inc,
            status: inc.status === 'Reported' ? 'Acknowledged' : inc.status,
            assignedManager: inc.assignedManager || who,
            acknowledgedAt: inc.acknowledgedAt || nowIso,
            acknowledgedBy: inc.acknowledgedBy || who,
            syncState: 'Acknowledged',
            timeline: [
              ...(inc.timeline || []),
              { at: nowIso, by: who, action: 'Acknowledged & Assigned', note: `Control room manager ${who} took ownership.` },
            ],
          }),
        }
      },
      runOnline: async () => ({}),
    }),

    dispatchAssistance: d => queueOrRun({
      op: 'dispatchAssistance',
      label: `Dispatch support boat`,
      payload: d,
      applyLocal: (cur, prev) => {
        const nowIso = new Date().toISOString()
        const who = d.assignedManager || prev?.user?.name || 'Operations Manager'
        const supportBoat = (cur.boats || []).find(b => b.id === d.supportBoatId)
        const inc = (cur.safetyIncidents || []).find(i => i.id === d.incidentId)
        const astId = uid('ast_')
        const astRef = 'AST-2026-' + String(Math.floor(10000 + Math.random() * 89999))
        const assistance = {
          id: astId,
          ref: astRef,
          incidentId: d.incidentId,
          incidentRef: inc?.ref || '',
          boatId: inc?.boatId || d.boatId,
          supportBoatId: d.supportBoatId,
          supportBoatCode: supportBoat?.code || supportBoat?.regNo || 'Support',
          assignedManager: who,
          dispatchedAt: nowIso,
          etaMinutes: +d.etaMinutes || 45,
          arrivedAt: null,
          resolvedAt: null,
          status: 'Dispatched',
          fuelIssueIds: [],
          workOrderIds: [],
          notes: d.notes || `Dispatched ${supportBoat?.code || 'support boat'} to assist ${inc?.ref || ''}`,
        }
        return {
          branchPatch: {
            assistanceActions: [assistance, ...(cur.assistanceActions || [])],
            boats: (cur.boats || []).map(b => b.id !== d.supportBoatId ? b : { ...b, status: 'Support Dispatch' }),
            safetyIncidents: (cur.safetyIncidents || []).map(i => i.id !== d.incidentId ? i : {
              ...i,
              status: 'Assistance Dispatched',
              assignedManager: who,
              acknowledgedAt: i.acknowledgedAt || nowIso,
              acknowledgedBy: i.acknowledgedBy || who,
              assistanceId: astId,
              syncState: 'Acknowledged',
              timeline: [
                ...(i.timeline || []),
                {
                  at: nowIso,
                  by: who,
                  action: `Assistance Dispatched · ${astRef}`,
                  note: `Support boat ${supportBoat?.code || ''} (${supportBoat?.name || ''}) dispatched · ETA ${assistance.etaMinutes} min. ${d.notes || ''}`,
                },
              ],
            }),
          },
          result: { assistance },
        }
      },
      runOnline: async () => ({}),
    }),

    updateAssistanceProgress: (assistanceId, nextStage, note = '') => queueOrRun({
      op: 'updateAssistanceProgress',
      label: `Assistance ${nextStage}`,
      payload: { assistanceId, nextStage, note },
      applyLocal: (cur, prev) => {
        const nowIso = new Date().toISOString()
        const who = prev?.user?.name || 'Operations Manager'
        const target = (cur.assistanceActions || []).find(a => a.id === assistanceId)
        const incStatus = nextStage === 'Arrived' ? 'Assistance Arrived'
          : nextStage === 'Completed' ? 'Resolved' : 'Assistance Dispatched'
        return {
          ...cur,
          assistanceActions: (cur.assistanceActions || []).map(a => a.id !== assistanceId ? a : {
            ...a,
            status: nextStage,
            arrivedAt: nextStage === 'Arrived' ? (a.arrivedAt || nowIso) : a.arrivedAt,
            resolvedAt: nextStage === 'Completed' ? nowIso : a.resolvedAt,
          }),
          boats: nextStage === 'Completed' && target?.supportBoatId
            ? (cur.boats || []).map(b => b.id !== target.supportBoatId ? b : { ...b, status: 'Operational' })
            : (cur.boats || []),
          safetyIncidents: (cur.safetyIncidents || []).map(i => i.id !== target?.incidentId ? i : {
            ...i,
            status: incStatus,
            resolvedAt: nextStage === 'Completed' ? nowIso : i.resolvedAt,
            timeline: [
              ...(i.timeline || []),
              { at: nowIso, by: who, action: incStatus, note: note || `Assistance ${target?.ref || ''} marked ${nextStage}.` },
            ],
          }),
        }
      },
      runOnline: async () => ({}),
    }),

    closeIncident: (incidentId, closureNotes = '', boatNextStatus = 'At Sea') => queueOrRun({
      op: 'closeIncident',
      label: 'Close safety incident',
      payload: { incidentId, closureNotes },
      applyLocal: (cur, prev) => {
        const nowIso = new Date().toISOString()
        const who = prev?.user?.name || 'Operations Manager'
        const target = (cur.safetyIncidents || []).find(i => i.id === incidentId)
        return {
          ...cur,
          safetyIncidents: (cur.safetyIncidents || []).map(i => i.id !== incidentId ? i : {
            ...i,
            status: 'Closed',
            resolvedAt: i.resolvedAt || nowIso,
            closedAt: nowIso,
            closureNotes: closureNotes || 'Assistance completed and verified by manager.',
            timeline: [
              ...(i.timeline || []),
              { at: nowIso, by: who, action: 'Closed & Reviewed', note: closureNotes || 'Incident verified closed with full audit trail.' },
            ],
          }),
          assistanceActions: target?.assistanceId
            ? (cur.assistanceActions || []).map(a => a.id !== target.assistanceId ? a : { ...a, status: 'Completed', resolvedAt: a.resolvedAt || nowIso })
            : (cur.assistanceActions || []),
          boats: (cur.boats || []).map(b => {
            if (b.id === target?.boatId) return { ...b, status: boatNextStatus }
            const linkedAst = (cur.assistanceActions || []).find(a => a.id === target?.assistanceId)
            if (linkedAst && b.id === linkedAst.supportBoatId) return { ...b, status: 'Operational' }
            return b
          }),
        }
      },
      runOnline: async () => ({}),
    }),

    // ── Full Settlement ───────────────────────────────────────────────────────
    createSeasonSettlement: d => {
      const payload = {
        supplier_id: d.supId, boat_id: d.boatId, season_id: d.seasonId || '',
        agreed_earnings: d.agreedEarnings, previous_paid: d.previousPaid || 0,
        fuel_deducted: d.fuelDeducted || 0, maint_deducted: d.maintDeducted || 0,
        gear_deducted: d.gearDeducted || 0, food_deducted: d.foodDeducted || 0,
        advances_deducted: d.advancesDeducted || 0, other_deducted: d.otherDeducted || 0,
        method: d.method || 'M-Pesa (Mobile Money)',
        settlement_type: d.settlementType || 'Full Season Settlement',
        notes: d.notes || '',
      }
      return queueOrRun({
        op: 'createSeasonSettlement',
        label: 'Season settlement voucher',
        payload,
        applyLocal: cur => ({
          ...cur,
          fullSettlements: [{ id: uid('fs_'), date: today(), ...d, offlinePending: true }, ...(cur.fullSettlements || [])],
        }),
        runOnline: async () => {
          const r = await api.createFullSettlement(bid, payload)
          patchBranchData(bid, { fullSettlements: [r.settlement, ...(authState.branchData[bid]?.fullSettlements || [])] })
        },
      })
    },

    // ── Staff & Vessel Account Provisioning ────────────────────────────────────
    addStaff: async d => {
      const cleanUsername = String(d.username || '').trim().toLowerCase()
      const boat = (s?.boats || []).find(b => b.id === d.assignedBoatId)
      const vesselMeta = {
        assignedBoatId: d.assignedBoatId || '',
        assignedBoatCode: boat?.code || d.assignedBoatCode || '',
        assignedBoatName: boat?.name || d.assignedBoatName || '',
        fishermanId: d.fishermanId || '',
        supId: d.supId || '',
        memberPosition: d.memberPosition || '',
        salary: +d.salary || 0,
        vesselRole: (d.role === 'Vessel Captain' || d.role === 'Fisherman / Crew') ? d.role : '',
      }
      saveVesselLink(cleanUsername, vesselMeta)

      const newLocalUser = {
        id: uid('u_'),
        username: cleanUsername,
        name: String(d.name || '').trim(),
        role: d.role,
        phone: d.phone || '',
        branch: d.branch || 'all',
        salary: +d.salary || 0,
        active: d.active !== false,
        assignedBoatId: vesselMeta.assignedBoatId,
        assignedBoatCode: vesselMeta.assignedBoatCode,
        assignedBoatName: vesselMeta.assignedBoatName,
        fishermanId: vesselMeta.fishermanId,
        supId: vesselMeta.supId,
        memberPosition: vesselMeta.memberPosition,
        pinHash: d.pin ? H(String(d.pin)) : '',
        module_keys: vesselMeta.vesselRole ? ['captain'] : undefined,
      }

      if (isDemo || demoOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        setAuthState(prev => ({ ...prev, staff: [...(prev.staff || []), newLocalUser] }))
        return newLocalUser
      }

      let r
      try {
        r = await api.createStaff({
          username: cleanUsername,
          name: newLocalUser.name,
          password: d.pin,
          role: d.role,
          phone: d.phone || '',
          branch_ids: d.branch && d.branch !== 'all' ? [d.branch] : [],
          salary: +d.salary || 0,
          assignedBoatId: vesselMeta.assignedBoatId,
          fishermanId: vesselMeta.fishermanId,
        })
      } catch (err) {
        if (err?.status === 422 && vesselMeta.vesselRole) {
          r = await api.createStaff({
            username: cleanUsername,
            name: newLocalUser.name,
            password: d.pin,
            role: 'Purchasing Officer',
            phone: d.phone || '',
            branch_ids: d.branch && d.branch !== 'all' ? [d.branch] : [],
            module_keys: ['captain'],
          })
        } else {
          throw err
        }
      }

      const merged = {
        ...newLocalUser,
        ...r,
        role: d.role,
        salary: r?.salary ?? newLocalUser.salary,
        assignedBoatId: r?.assignedBoatId || vesselMeta.assignedBoatId,
        assignedBoatCode: r?.assignedBoatCode || vesselMeta.assignedBoatCode,
        assignedBoatName: r?.assignedBoatName || vesselMeta.assignedBoatName,
        fishermanId: r?.fishermanId || vesselMeta.fishermanId,
        supId: r?.supId || vesselMeta.supId,
        memberPosition: r?.memberPosition || vesselMeta.memberPosition,
        active: r?.active !== false,
        module_keys: r?.module_keys?.length ? r.module_keys : newLocalUser.module_keys,
      }
      setAuthState(prev => ({ ...prev, staff: [...(prev.staff || []), merged] }))
      return merged
    },

    updStaff: async (id, d) => {
      const existing = (authState.staff || []).find(u => u.id === id)
      const cleanUsername = String(d.username || existing?.username || '').trim().toLowerCase()
      const boat = (s?.boats || []).find(b => b.id === (d.assignedBoatId ?? existing?.assignedBoatId))
      const vesselMeta = {
        assignedBoatId: d.assignedBoatId !== undefined ? d.assignedBoatId : (existing?.assignedBoatId || ''),
        assignedBoatCode: boat?.code || d.assignedBoatCode || existing?.assignedBoatCode || '',
        assignedBoatName: boat?.name || d.assignedBoatName || existing?.assignedBoatName || '',
        fishermanId: d.fishermanId !== undefined ? d.fishermanId : (existing?.fishermanId || ''),
        supId: d.supId !== undefined ? d.supId : (existing?.supId || ''),
        memberPosition: d.memberPosition !== undefined ? d.memberPosition : (existing?.memberPosition || ''),
        salary: d.salary !== undefined ? (+d.salary || 0) : (+existing?.salary || 0),
        vesselRole: (d.role === 'Vessel Captain' || d.role === 'Fisherman / Crew') ? d.role : '',
      }
      saveVesselLink(cleanUsername, vesselMeta)

      const localPatch = {
        name: d.name,
        role: d.role,
        phone: d.phone || '',
        branch: d.branch || existing?.branch || 'all',
        salary: vesselMeta.salary,
        active: d.active !== false,
        assignedBoatId: vesselMeta.assignedBoatId,
        assignedBoatCode: vesselMeta.assignedBoatCode,
        assignedBoatName: vesselMeta.assignedBoatName,
        fishermanId: vesselMeta.fishermanId,
        supId: vesselMeta.supId,
        memberPosition: vesselMeta.memberPosition,
        module_keys: vesselMeta.vesselRole ? ['captain'] : undefined,
        ...(d.pin ? { pinHash: H(String(d.pin)) } : {}),
      }

      if (isDemo || demoOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        setAuthState(prev => ({
          ...prev,
          staff: (prev.staff || []).map(u => u.id !== id ? u : { ...u, ...localPatch }),
          user: prev.user?.id === id ? { ...prev.user, ...localPatch } : prev.user,
        }))
        return { ...existing, ...localPatch }
      }

      const apiPatch = { name: d.name, role: d.role, phone: d.phone, active: d.active }
      if (d.pin) apiPatch.password = d.pin
      let r
      try {
        r = await api.updateStaff(id, apiPatch)
      } catch (err) {
        if (err?.status === 422 && vesselMeta.vesselRole) {
          r = await api.updateStaff(id, { ...apiPatch, role: 'Purchasing Officer', module_keys: ['captain'] })
        } else {
          throw err
        }
      }
      const merged = { ...existing, ...r, ...localPatch }
      setAuthState(prev => ({
        ...prev,
        staff: (prev.staff || []).map(u => u.id !== id ? u : merged),
        user: prev.user?.id === id ? { ...prev.user, ...merged } : prev.user,
      }))
      return merged
    },

    payStaff: d => queueOrRun({
      op: 'payStaff',
      label: `Staff payment: ${d.staffName}`,
      payload: d,
      applyLocal: (cur, prev) => {
        const net = Math.max(0, (+d.gross || 0) - (+d.deduction || 0))
        const voucher = {
          id: uid('spay_'),
          no: 'PAY-EMP-' + String(Date.now()).slice(-4),
          date: today(),
          staffId: d.staffId,
          staffName: d.staffName,
          role: d.role,
          type: d.type || 'Mshahara',
          month: d.month || today().slice(0, 7),
          gross: +d.gross || 0,
          deduction: +d.deduction || 0,
          net,
          method: d.method || 'M-Pesa',
          note: d.note || '',
          paidBy: prev?.user?.name || 'Manager',
        }
        return {
          ...cur,
          staffPayments: [voucher, ...(cur.staffPayments || [])],
        }
      },
      runOnline: async () => ({}),
    }),

    runPayroll: d => queueOrRun({
      op: 'runPayroll',
      label: `Monthly payroll (${d.month})`,
      payload: d,
      applyLocal: (cur, prev) => {
        const items = (d.items || []).filter(u => (+u.salary || 0) > 0)
        const vouchers = items.map((u, idx) => ({
          id: uid('spay_') + idx,
          no: 'PAY-EMP-' + String(Date.now() + idx).slice(-4),
          date: today(),
          staffId: u.id,
          staffName: u.name,
          role: u.role,
          type: 'Mshahara',
          month: d.month || today().slice(0, 7),
          gross: +u.salary || 0,
          deduction: 0,
          net: +u.salary || 0,
          method: d.method || 'Benki (CRDB / NMB)',
          note: `Monthly batch payroll (${d.month})`,
          paidBy: prev?.user?.name || 'Manager',
        }))
        return {
          ...cur,
          staffPayments: [...vouchers, ...(cur.staffPayments || [])],
        }
      },
      runOnline: async () => ({}),
    }),

    // ── Legacy compatibility ───────────────────────────────────────────────────
    settleFisherman: d => a.createSeasonSettlement({
      supId: d.supId, boatId: d.boatId || '', seasonId: d.seasonId || '',
      agreedEarnings: d.fishTotal || 0, previousPaid: 0,
      fuelDeducted: d.fuelDeducted || 0, maintDeducted: d.maintDeducted || 0,
      method: d.method || 'M-Pesa (Mobile Money)', notes: d.notes || '',
    }),

    createFishermanAccount: async d => {
      const existingSupId = d.existingSupId || ''
      const existingBoatId = d.existingBoatId || ''
      const site = d.site || SITES[0]
      const cleanName = String(d.name || '').trim()
      const cleanBoatName = String(d.boatName || '').trim() || `${cleanName}'s Vessel`
      const cleanBoatReg = String(d.boatReg || '').trim() || ('TZ-' + String(Math.floor(100 + Math.random() * 899)))
      const cleanBoatCode = String(d.boatCode || '').trim() || ('MT-' + String(Math.floor(100 + Math.random() * 899)))

      const supPayload = existingSupId
        ? null
        : {
            name: cleanName,
            phone: d.phone || '',
            site,
            cat: d.cat || 'Company-managed Fishermen',
            source_type: d.source_type || (String(d.cat || '').toLowerCase().includes('independent') ? 'independent' : 'internal'),
            boat: `${cleanBoatCode} · ${cleanBoatName}`,
            nida: d.nida || '',
            creditLimit: +d.creditLimit || 2000000,
            status: 'Active',
          }

      const supplierPatch = existingSupId
        ? {
            site,
            boat: `${cleanBoatCode} · ${cleanBoatName}`,
            creditLimit: +d.creditLimit || 2000000,
            ...(d.phone ? { phone: d.phone } : {}),
            ...(d.nida ? { nida: d.nida } : {}),
          }
        : null

      const incomingCrew = (d.crewMembers || [])
        .filter(c => c && String(c.name || '').trim())
        .map(c => ({
          name: String(c.name).trim(),
          role: c.role || 'Crew',
          phone: c.phone || '',
          nida: c.nida || '',
          active: true,
        }))

      const boatPayload = existingBoatId
        ? null
        : {
            code: cleanBoatCode,
            regNo: cleanBoatReg,
            name: cleanBoatName,
            landingSite: site,
            ownerType: d.ownerType || (String(d.cat || '').toLowerCase().includes('independent') ? 'Fisherman-owned' : 'Company-managed'),
            ownerId: existingSupId || '',
            captainId: existingSupId || '',
            captain: d.captain || cleanName,
            captainPhone: d.phone || '',
            engine: d.engine || 'Yamaha 40HP Enduro',
            boatType: d.boatType || 'Planked Wooden Mashua (10m)',
            fuelTankCapacityL: +d.tankCapacity || 150,
            estimatedFuelL: +d.estimatedFuelL || 0,
            capacityKg: +d.fishBoxCapacity || 1500,
            status: 'Operational',
            crewMembers: incomingCrew,
          }

      const tempSupId = existingSupId || uid('sup_')
      const tempBoatId = existingBoatId || uid('boat_')

      const buildCrewRows = (supIdVal, boatIdVal, boatRefName, boatRefReg) => {
        const rows = [
          {
            id: uid('ca_'),
            boatId: boatIdVal,
            boatReg: boatRefReg,
            boatName: boatRefName,
            supId: supIdVal,
            fishermanName: d.captain || cleanName,
            position: 'Captain',
            accountType: 'Permanent',
            phone: d.phone || '',
            nida: d.nida || '',
            startDate: today(),
            rateAgreement: 'Captain Share',
            status: 'Active',
          },
          ...incomingCrew.map(m => ({
            id: uid('ca_'),
            boatId: boatIdVal,
            boatReg: boatRefReg,
            boatName: boatRefName,
            supId: supIdVal,
            fishermanName: m.name,
            position: m.role || 'Crew',
            accountType: 'Permanent',
            phone: m.phone || '',
            nida: m.nida || '',
            startDate: today(),
            rateAgreement: '12% Catch Share',
            status: 'Active',
          })),
        ]
        return rows
      }

      const crewAssignmentApiPayloads = buildCrewRows(tempSupId, tempBoatId, cleanBoatName, cleanBoatCode || cleanBoatReg).map(r => ({
        boat_id: r.boatId,
        boat_reg: r.boatReg,
        boat_name: r.boatName,
        supplier_id: r.supId,
        fisherman_name: r.fishermanName,
        position: r.position,
        account_type: r.accountType,
        phone: r.phone,
        nida: r.nida,
        start_date: r.startDate,
        rate_agreement: r.rateAgreement,
      }))

      const res = await queueOrRun({
        op: 'createFishermanAccount',
        label: `Onboard fisherman & boat: ${cleanName}`,
        payload: {
          existingSupId,
          existingBoatId,
          supplier: supPayload,
          supplierPatch,
          boat: boatPayload,
          boatPatch: existingBoatId
            ? {
                captain: d.captain || cleanName,
                captainPhone: d.phone || '',
                landingSite: site,
                ...(incomingCrew.length ? { crewMembers: incomingCrew } : {}),
              }
            : null,
          crewAssignments: crewAssignmentApiPayloads,
        },
        tempId: existingSupId ? undefined : tempSupId,
        applyLocal: (cur, _prev, asDeliveredDemo) => {
          const curSups = cur.suppliers || []
          const curBoats = cur.boats || []
          const curAssigns = cur.boatCrewAssignments || []

          const nextSuppliers = existingSupId
            ? curSups.map(x => (x.id !== existingSupId ? x : { ...x, ...(supplierPatch || {}), offlinePending: !asDeliveredDemo }))
            : [
                ...curSups,
                {
                  id: tempSupId,
                  no: asDeliveredDemo ? `SUP-${String(curSups.length + 1).padStart(3, '0')}` : 'SUP-OFF-' + String(Date.now()).slice(-3),
                  ...supPayload,
                  offlinePending: !asDeliveredDemo,
                },
              ]

          const existingBoatObj = existingBoatId ? curBoats.find(b => b.id === existingBoatId) : null
          const resolvedBoatName = existingBoatObj?.name || cleanBoatName
          const resolvedBoatReg = existingBoatObj?.code || existingBoatObj?.regNo || cleanBoatCode || cleanBoatReg

          const nextBoats = existingBoatId
            ? curBoats.map(b => {
                if (b.id !== existingBoatId) return b
                const prevCrew = Array.isArray(b.crewMembers) ? b.crewMembers : []
                const mergedCrew = [...prevCrew]
                incomingCrew.forEach(mc => {
                  if (!mergedCrew.some(ex => String(ex.name || '').trim().toLowerCase() === mc.name.toLowerCase())) {
                    mergedCrew.push(mc)
                  }
                })
                return {
                  ...b,
                  ownerId: tempSupId,
                  captainId: tempSupId,
                  captain: d.captain || cleanName || b.captain,
                  captainPhone: d.phone || b.captainPhone,
                  landingSite: site || b.landingSite,
                  crewMembers: mergedCrew,
                  offlinePending: !asDeliveredDemo,
                }
              })
            : [
                ...curBoats,
                {
                  id: tempBoatId,
                  ...boatPayload,
                  ownerId: tempSupId,
                  captainId: tempSupId,
                  offlinePending: !asDeliveredDemo,
                },
              ]

          const candidateAssigns = buildCrewRows(tempSupId, tempBoatId, resolvedBoatName, resolvedBoatReg)
          const existingKeys = new Set(
            curAssigns
              .filter(ca => ca.boatId === tempBoatId)
              .map(ca => String(ca.fishermanName || '').trim().toLowerCase())
          )
          const newAssigns = candidateAssigns
            .filter(ca => {
              const key = String(ca.fishermanName || '').trim().toLowerCase()
              if (!key || existingKeys.has(key)) return false
              existingKeys.add(key)
              return true
            })
            .map(ca => ({ ...ca, offlinePending: !asDeliveredDemo }))

          return {
            branchPatch: {
              suppliers: nextSuppliers,
              boats: nextBoats,
              boatCrewAssignments: [...newAssigns, ...curAssigns],
            },
            result: { itemId: tempSupId, boatId: tempBoatId },
          }
        },
        runOnline: async () => {
          let resolvedSupId = existingSupId
          let createdSup = null
          if (existingSupId) {
            await api.patchCollectionItem(bid, 'suppliers', existingSupId, supplierPatch || {}).catch(() => {})
          } else {
            const r = await api.createCollectionItem(bid, 'suppliers', supPayload)
            createdSup = r.item
            resolvedSupId = r.item?.id || ''
          }

          let resolvedBoatId = existingBoatId
          let createdBoat = null
          if (existingBoatId) {
            await api.patchCollectionItem(bid, 'boats', existingBoatId, {
              ownerId: resolvedSupId,
              captainId: resolvedSupId,
              captain: d.captain || cleanName,
              captainPhone: d.phone || '',
              landingSite: site,
            }).catch(() => {})
          } else {
            const boatR = await api.createCollectionItem(bid, 'boats', {
              ...boatPayload,
              ownerId: resolvedSupId,
              captainId: resolvedSupId,
            })
            createdBoat = boatR.item
            resolvedBoatId = boatR.item?.id || ''
          }

          const createdAssigns = []
          for (const ca of crewAssignmentApiPayloads) {
            try {
              const ar = await api.assignCrew(bid, {
                ...ca,
                boat_id: resolvedBoatId || ca.boat_id,
                supplier_id: resolvedSupId || ca.supplier_id,
              })
              if (ar?.assignment) createdAssigns.push(ar.assignment)
            } catch {}
          }

          setAuthState(prev => {
            const cur = prev.branchData[bid] || {}
            return {
              ...prev,
              branchData: {
                ...prev.branchData,
                [bid]: {
                  ...cur,
                  suppliers: existingSupId
                    ? (cur.suppliers || []).map(x => (x.id !== existingSupId ? x : { ...x, ...(supplierPatch || {}) }))
                    : [...(cur.suppliers || []), createdSup].filter(Boolean),
                  boats: existingBoatId
                    ? (cur.boats || []).map(b => (b.id !== existingBoatId ? b : {
                        ...b,
                        ownerId: resolvedSupId,
                        captainId: resolvedSupId,
                        captain: d.captain || cleanName || b.captain,
                        landingSite: site || b.landingSite,
                      }))
                    : [...(cur.boats || []), createdBoat].filter(Boolean),
                  boatCrewAssignments: [...createdAssigns, ...(cur.boatCrewAssignments || [])],
                },
              },
            }
          })
          return { itemId: resolvedSupId, boatId: resolvedBoatId }
        },
      })
      return res?.itemId || tempSupId
    },

    updateBoatCrew: (boatId, crewMembers, addedMember = null) => {
      const boatObj = (s?.boats || []).find(b => b.id === boatId)
      const assignmentRow = addedMember?.name
        ? {
            id: uid('ca_'),
            boatId,
            boatReg: boatObj?.code || boatObj?.regNo || '',
            boatName: boatObj?.name || '',
            supId: boatObj?.ownerId || boatObj?.captainId || '',
            fishermanName: addedMember.name.trim(),
            position: addedMember.role || 'Crew',
            accountType: 'Permanent',
            phone: addedMember.phone || '',
            nida: addedMember.nida || '',
            startDate: today(),
            rateAgreement: '12% Catch Share',
            status: 'Active',
          }
        : null
      const assignmentApiPayload = assignmentRow
        ? {
            boat_id: assignmentRow.boatId,
            boat_reg: assignmentRow.boatReg,
            boat_name: assignmentRow.boatName,
            supplier_id: assignmentRow.supId,
            fisherman_name: assignmentRow.fishermanName,
            position: assignmentRow.position,
            account_type: assignmentRow.accountType,
            phone: assignmentRow.phone,
            nida: assignmentRow.nida,
            start_date: assignmentRow.startDate,
            rate_agreement: assignmentRow.rateAgreement,
          }
        : null

      return queueOrRun({
        op: 'updateBoatCrew',
        label: 'Update boat crew roster',
        payload: { boatId, crewMembers, crewAssignment: assignmentApiPayload },
        applyLocal: (cur, _prev, asDeliveredDemo) => {
          const curAssigns = cur.boatCrewAssignments || []
          const alreadyExists = assignmentRow && curAssigns.some(
            ca => ca.boatId === boatId && String(ca.fishermanName || '').trim().toLowerCase() === assignmentRow.fishermanName.toLowerCase()
          )
          return {
            branchPatch: {
              boats: (cur.boats || []).map(b => (b.id !== boatId ? b : { ...b, crewMembers, offlinePending: !asDeliveredDemo })),
              boatCrewAssignments: assignmentRow && !alreadyExists
                ? [{ ...assignmentRow, offlinePending: !asDeliveredDemo }, ...curAssigns]
                : curAssigns,
            },
          }
        },
        runOnline: () =>
          mutation(
            dt => ({
              ...dt,
              boats: dt.boats.map(b => (b.id !== boatId ? b : { ...b, crewMembers })),
              boatCrewAssignments: assignmentRow
                ? [assignmentRow, ...(dt.boatCrewAssignments || [])]
                : (dt.boatCrewAssignments || []),
            }),
            async () => {
              await api.patchCollectionItem(bid, 'boats', boatId, { crewMembers })
              if (assignmentApiPayload) {
                await api.assignCrew(bid, assignmentApiPayload).catch(() => {})
              }
            }
          ),
      })
    },

    updateCrewAssignment: (id, d) => queueOrRun({
      op: 'updateCrewAssignment',
      label: 'Update crew assignment',
      payload: { id, patch: d },
      applyLocal: cur => ({
        ...cur,
        boatCrewAssignments: (cur.boatCrewAssignments || []).map(x => x.id !== id ? x : { ...x, ...d, offlinePending: true }),
      }),
      runOnline: () => api.patchCollectionItem(bid, 'boatCrewAssignments', id, d),
    }),

    reset: () => {},
  }

  const db  = { ses: authState.user ? { kind: 'tenant', tid: authState.tenant?.id, uid: authState.user?.id, bid } : null, tenants: [], plat: { admin: {}, log: [] } }
  const T   = authState.tenant
  const B   = authState.branches.find(b => b.id === bid)
  const me  = authState.user
  const ses = db.ses || {}

  return (
    <C.Provider value={{
      s,
      a,
      db,
      T,
      B,
      me,
      x,
      ses,
      lang,
      setLang,
      t,
      spLabel,
      catLabel,
      gradeLabel,
      authState,
      isOnline: device.isOnline,
      isSlowNetwork: device.isSlowNetwork,
      lowBandwidthMode: device.lowBandwidthMode,
      pendingQueue,
      pendingSyncCount: pendingQueue.length,
      syncing,
      lastSyncAt,
      syncError,
      syncNow,
      clearFailedQueueItem,
      offlineHydrated: authState.offlineHydrated,
      isDemo,
      demoOffline,
      setDemoOffline,
    }}>
      {authState.loading ? null : children}
    </C.Provider>
  )
}
