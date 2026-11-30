import React, { useState, useEffect, useMemo } from 'react'
import {
  Ship,
  Anchor,
  Users,
  Navigation,
  Fuel as FuelIcon,
  Wrench,
  ShieldAlert,
  Fish,
  Wallet,
  History,
  Plus,
  ChevronLeft,
  Phone,
  Clock,
  MapPin,
  Radio,
  Smartphone,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Play,
  Flag,
  Map as MapIcon,
  List,
  Search,
  ChevronRight
} from 'lucide-react'
import {
  useS,
  SITES,
  getAllLandingSites,
  getLatestBoatLocation,
  getBoatLocationHistory,
  getLocationFreshness,
  getActiveBoatTrip,
  getOpenBoatIncidents,
  supAccountStatement,
  tot
} from '../store'
import { Badge, Modal, Field, f, tzs, fmtT } from '../ui'
import DataTable, { TableCode, TableStack, TableViewBtn } from '../components/DataTable'
import FleetMap from '../components/FleetMap'
import FishermanAccountModal, { resolveFishermanAccount } from '../components/FishermanAccountModal'
import {
  FuelIssueModal,
  CrewAssignModal,
  TripFormModal,
  SafetyIncidentModal,
  AssistanceDispatchModal,
  WorkOrderModal,
  captureBestGps
} from '../components/SharedForms'

const BOAT_TABS = [
  { id: 'overview', label: ['Muhtasari', 'Overview'], icon: Ship },
  { id: 'crew', label: ['Wahudumu', 'Crew'], icon: Users },
  { id: 'trips', label: ['Safari', 'Trips'], icon: Anchor },
  { id: 'fuel', label: ['Mafuta', 'Fuel'], icon: FuelIcon },
  { id: 'maint', label: ['Gharama & Matengenezo', 'Expenses & Maint.'], icon: Wrench },
  { id: 'location', label: ['Eneo & Usalama', 'Location & Safety'], icon: Navigation },
  { id: 'fish', label: ['Samaki & Mizigo', 'Fish & Deliveries'], icon: Fish },
  { id: 'accounts', label: ['Akaunti', 'Accounts'], icon: Wallet },
  { id: 'history', label: ['Historia', 'History'], icon: History },
]

export default function Fleet({ go }) {
  const { s, a, t, spLabel, gradeLabel, T } = useS()
  const boats = s?.boats || []
  const allLandingSites = useMemo(() => getAllLandingSites(s, T), [s, T])

  const [viewMode, setViewMode] = useState('fleet') // 'fleet' | 'profile'
  const [fleetDisplay, setFleetDisplay] = useState('map') // 'map' | 'list'
  const [selectedBoatId, setSelectedBoatId] = useState(s?.activeBoatId || boats[0]?.id || '')
  const [profileTab, setProfileTab] = useState('overview')
  const [fleetSearch, setFleetSearch] = useState('')
  const [fleetFilter, setFleetFilter] = useState('all') // 'all' | 'alerts' | 'sea' | 'docked'

  // Shared modal states
  const [fuelModal, setFuelModal] = useState(false)
  const [crewModal, setCrewModal] = useState(false)
  const [tripModal, setTripModal] = useState(false)
  const [tripToClose, setTripToClose] = useState(null)
  const [incidentModal, setIncidentModal] = useState(false)
  const [workOrderModal, setWorkOrderModal] = useState(false)
  const [dispatchIncident, setDispatchIncident] = useState(null)
  const [newBoatModal, setNewBoatModal] = useState(false)
  const [pingingGps, setPingingGps] = useState(false)
  const [accountTarget, setAccountTarget] = useState(null)

  const buildEmptyNewBoatForm = () => {
    const nextNum = String(boats.length + 12).padStart(3, '0')
    return {
      code: `MT-${nextNum}`,
      name: '',
      regNo: `TZ-MWZ-${nextNum}`,
      captainMode: 'new',
      captainSupId: (s?.suppliers || [])[0]?.id || '',
      captain: '',
      captainPhone: '',
      siteMode: 'existing',
      landingSite: allLandingSites[0] || SITES[0],
      newLandingSite: '',
      engine: 'Yamaha 40HP Enduro 2-Stroke',
      boatType: 'FRP Insulated Catch Vessel (10m)',
      ownerType: 'Company-managed',
    }
  }

  const [newBoatForm, setNewBoatForm] = useState(buildEmptyNewBoatForm)

  const openNewBoatModal = () => {
    setNewBoatForm(buildEmptyNewBoatForm())
    setNewBoatModal(true)
  }

  // Listen for deep-link requests from Dashboard / Safety
  useEffect(() => {
    const checkPending = () => {
      try {
        const raw = sessionStorage.getItem('ft_open_boat')
        if (raw) {
          const { boatId, tab } = JSON.parse(raw)
          if (boatId) {
            setSelectedBoatId(boatId)
            setViewMode('profile')
            if (tab) setProfileTab(tab)
          }
          sessionStorage.removeItem('ft_open_boat')
        }
      } catch {}
    }
    checkPending()
    const onOpenBoat = e => {
      if (e.detail?.boatId) {
        setSelectedBoatId(e.detail.boatId)
        setViewMode('profile')
        if (e.detail.tab) setProfileTab(e.detail.tab)
      }
    }
    window.addEventListener('aquacatch:open-boat', onOpenBoat)
    return () => window.removeEventListener('aquacatch:open-boat', onOpenBoat)
  }, [])

  const boat = boats.find(b => b.id === selectedBoatId) || boats[0] || null

  const openBoat = (boatId, tab = 'overview') => {
    setSelectedBoatId(boatId)
    a.setActiveBoat(boatId)
    setProfileTab(tab)
    setViewMode('profile')
  }

  // Enriched boat data for selected boat
  const activeTrip = boat ? getActiveBoatTrip(s, boat.id) : null
  const latestLoc = boat ? getLatestBoatLocation(s, boat.id) : null
  const locHistory = boat ? getBoatLocationHistory(s, boat.id) : []
  const freshness = getLocationFreshness(latestLoc?.capturedAt, latestLoc?.signalQuality)
  const openIncidents = boat ? getOpenBoatIncidents(s, boat.id) : []
  const allBoatIncidents = (s?.safetyIncidents || []).filter(i => i.boatId === boat?.id)
  const crewAll = (s?.boatCrewAssignments || []).filter(c => c.boatId === boat?.id)
  const activeCrew = crewAll.filter(c => c.status === 'Active')
  const pastCrew = crewAll.filter(c => c.status !== 'Active')
  const boatKibalua = (s?.kibaluaEngagements || []).filter(k => k.boatId === boat?.id)
  const boatTrips = (s?.boatTrips || []).filter(tr => tr.boatId === boat?.id)
  const boatFuel = (s?.fuelIssues || []).filter(fi => fi.boatId === boat?.id)
  const boatMaint = (s?.maintenanceOrders || []).filter(wo => wo.boatId === boat?.id)
  const boatBatches = (s?.batches || []).filter(bt => bt.boatId === boat?.id || bt.sup === boat?.ownerId)
  const boatSeason = (s?.seasons || []).find(se => se.id === (boat?.seasonId || s?.activeSeasonId))

  // Unified individual fisherman accounts for this single boat (Captain, Owner, Permanent Crew, Kibalua)
  const boatMemberAccounts = useMemo(() => {
    if (!boat || !s) return []
    const seen = new Set()
    const list = []

    const pushMember = (key, target, roleLabel, statusLabel) => {
      if (!key || seen.has(key)) return
      seen.add(key)
      const resolved = resolveFishermanAccount(s, target)
      list.push({
        key,
        target,
        roleLabel,
        statusLabel,
        resolved,
      })
    }

    crewAll.forEach(c => {
      const key = String(c.fishermanName || c.id).trim().toLowerCase()
      pushMember(
        key,
        { assignment: c, boatId: boat.id, supId: c.supId, name: c.fishermanName, phone: c.phone, nida: c.nida },
        `${c.position || 'Crew'} · ${c.rateAgreement || c.accountType || 'Permanent'}`,
        c.status
      )
    })

    boatKibalua.forEach(k => {
      const key = String(k.fishermanName || k.id).trim().toLowerCase()
      pushMember(
        key,
        { kibalua: k, boatId: boat.id, name: k.fishermanName, phone: k.phone },
        `Kibalua · ${tzs(k.dailyRate)}/siku`,
        k.status
      )
    })

    ;[boat.captainId, boat.ownerId].filter(Boolean).forEach(supId => {
      const sup = (s?.suppliers || []).find(x => x.id === supId)
      if (!sup) return
      const key = String(sup.name || sup.id).trim().toLowerCase()
      pushMember(
        key,
        { sup, boatId: boat.id, supId: sup.id, name: sup.name, phone: sup.phone, nida: sup.nida },
        sup.id === boat.captainId ? 'Nahodha / Captain' : (sup.cat || 'Vessel Owner'),
        sup.status || 'Active'
      )
    })

    return list
  }, [boat, s, crewAll, boatKibalua])

  // Combined unified history timeline
  const unifiedHistory = useMemo(() => {
    if (!boat) return []
    const items = []
    crewAll.forEach(c => items.push({
      id: 'h_c_' + c.id,
      at: c.startDate + 'T08:00:00Z',
      kind: 'Crew',
      title: `${c.fishermanName} (${c.position}) — ${c.status}`,
      detail: `${c.accountType} · ${c.rateAgreement || ''}`,
    }))
    boatTrips.forEach(tr => items.push({
      id: 'h_t_' + tr.id,
      at: tr.departedAt,
      kind: 'Trip',
      title: `${tr.tripNo} · ${tr.targetArea} (${tr.status})`,
      detail: `${tr.crewCount} crew · ${tr.fuelIssuedL}L fuel · ${tr.estimatedCatchKg || 0} kg`,
    }))
    locHistory.slice(0, 8).forEach(l => items.push({
      id: 'h_l_' + l.id,
      at: l.capturedAt,
      kind: 'GPS',
      title: `${l.areaName || 'GPS Position'} (${l.source} · ±${l.accuracyM}m)`,
      detail: `${l.lat.toFixed(4)}, ${l.lng.toFixed(4)} · ${l.syncState}`,
    }))
    boatFuel.forEach(fi => items.push({
      id: 'h_f_' + fi.id,
      at: fi.date + 'T07:30:00Z',
      kind: 'Fuel',
      title: `${fi.no} · ${fi.litres}L ${fi.fuel} (${tzs(fi.total)})`,
      detail: `${fi.arrangement}${fi.incidentId ? ' · Linked to Incident' : ''}`,
    }))
    boatMaint.forEach(wo => items.push({
      id: 'h_m_' + wo.id,
      at: wo.date + 'T10:00:00Z',
      kind: 'Maint',
      title: `${wo.no} · ${wo.title} (${wo.status})`,
      detail: `${tzs(wo.totalCost)} · ${wo.mechanic}`,
    }))
    allBoatIncidents.forEach(inc => items.push({
      id: 'h_i_' + inc.id,
      at: inc.capturedAt,
      kind: 'Safety',
      title: `${inc.ref} · ${inc.type.replace('_', ' ').toUpperCase()} (${inc.status})`,
      detail: inc.description,
    }))
    return items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  }, [boat, crewAll, boatTrips, locHistory, boatFuel, boatMaint, allBoatIncidents])

  const handleCapturePing = async () => {
    if (!boat) return
    setPingingGps(true)
    const gps = await captureBestGps(boat, latestLoc)
    await a.reportLocation({
      boatId: boat.id,
      boatCode: boat.code,
      tripId: activeTrip?.id || null,
      lat: gps.lat,
      lng: gps.lng,
      accuracyM: gps.accuracyM,
      source: gps.source,
      areaName: gps.isReal && gps.areaName ? gps.areaName : (latestLoc?.areaName || boat.landingSite),
      note: 'Manual GPS ping from Boat Profile',
    })
    setPingingGps(false)
  }

  const handleRegisterBoat = async () => {
    if (!newBoatForm.name.trim()) return
    const resolvedSite = (newBoatForm.siteMode === 'new' ? newBoatForm.newLandingSite : newBoatForm.landingSite).trim() || allLandingSites[0] || SITES[0]
    const existingCap = newBoatForm.captainMode === 'existing'
      ? (s?.suppliers || []).find(sup => sup.id === newBoatForm.captainSupId)
      : null
    const captainName = existingCap ? existingCap.name : newBoatForm.captain.trim()
    const captainPhone = existingCap ? (existingCap.phone || '') : newBoatForm.captainPhone.trim()
    const cleanCode = newBoatForm.code.trim() || `MT-${String(boats.length + 12).padStart(3, '0')}`
    await a.addBoat({
      code: cleanCode,
      name: newBoatForm.name.trim(),
      regNo: newBoatForm.regNo.trim() || cleanCode,
      captain: captainName,
      captainPhone,
      captainId: existingCap?.id || '',
      ownerId: existingCap?.id || '',
      landingSite: resolvedSite,
      engine: newBoatForm.engine,
      boatType: newBoatForm.boatType,
      ownerType: newBoatForm.ownerType,
      crewMembers: captainName ? [`${captainName} (Captain)`] : [],
      status: 'Operational',
      fuelTankCapacityL: 150,
      estimatedFuelL: 80,
      capacityKg: 1500,
    })
    setNewBoatModal(false)
  }

  const statusBadge = st => {
    if (st === 'Assistance Needed') return <Badge variant="red">{t('Inahitaji Msaada', 'Assistance Needed')}</Badge>
    if (st === 'At Sea') return <Badge variant="blue">{t('Iko Ziwani', 'At Sea')}</Badge>
    if (st === 'Support Dispatch') return <Badge variant="amber">{t('Kazi ya Msaada', 'Support Dispatch')}</Badge>
    if (st === 'Maintenance') return <Badge variant="amber">{t('Matengenezo', 'Maintenance')}</Badge>
    return <Badge variant="green">{st || 'Operational'}</Badge>
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 1: COMPANY-WIDE LIVE FLEET VIEW
  // ═══════════════════════════════════════════════════════════════════════════
  if (viewMode === 'fleet' || !boat) {
    const atSeaCount = boats.filter(b => b.status === 'At Sea' || b.status === 'Assistance Needed').length
    const alertCount = boats.filter(b => getOpenBoatIncidents(s, b.id).length > 0 || b.status === 'Assistance Needed').length
    const staleCount = boats.filter(b => {
      const loc = getLatestBoatLocation(s, b.id)
      const fr = getLocationFreshness(loc?.capturedAt, loc?.signalQuality)
      return fr.state === 'stale' || fr.state === 'unavailable'
    }).length

    const filteredFleetBoats = boats.filter(b => {
      const incs = getOpenBoatIncidents(s, b.id)
      const hasAlert = incs.length > 0 || b.status === 'Assistance Needed'
      if (fleetFilter === 'alerts' && !hasAlert) return false
      if (fleetFilter === 'sea' && b.status !== 'At Sea' && b.status !== 'Assistance Needed') return false
      if (fleetFilter === 'docked' && b.status !== 'Operational' && b.status !== 'Maintenance') return false
      const q = fleetSearch.trim().toLowerCase()
      if (!q) return true
      return (
        (b.code || '').toLowerCase().includes(q) ||
        (b.name || '').toLowerCase().includes(q) ||
        (b.regNo || '').toLowerCase().includes(q) ||
        (b.captain || '').toLowerCase().includes(q) ||
        (b.landingSite || '').toLowerCase().includes(q)
      )
    })

    const renderBoatCard = (b, { mapMode = false } = {}) => {
      const loc = getLatestBoatLocation(s, b.id)
      const fr = getLocationFreshness(loc?.capturedAt, loc?.signalQuality)
      const tr = getActiveBoatTrip(s, b.id)
      const incs = getOpenBoatIncidents(s, b.id)
      const cCount = (s?.boatCrewAssignments || []).filter(c => c.boatId === b.id && c.status === 'Active').length
      const fuelPct = Math.min(100, Math.round(((b.estimatedFuelL ?? 0) / (b.fuelTankCapacityL || 120)) * 100))
      const isSelectedOnMap = mapMode && selectedBoatId === b.id

      return (
        <div
          key={b.id}
          onClick={() => {
            if (mapMode) {
              setSelectedBoatId(b.id)
            } else {
              openBoat(b.id, incs.length > 0 ? 'location' : 'overview')
            }
          }}
          className={`bg-white border rounded-2xl p-3.5 cursor-pointer transition hover:shadow-md flex flex-col justify-between gap-2.5 ${
            isSelectedOnMap
              ? 'border-[#052d56] ring-2 ring-[#052d56]/20 shadow-sm'
              : incs.length > 0
                ? 'border-rose-300 bg-rose-50/20'
                : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-[#052d56] text-white">
                    {b.code || b.regNo}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 break-words">{b.regNo}</span>
                  {isSelectedOnMap && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-[#052d56]">
                      {t('Kwenye Ramani', 'On Map')}
                    </span>
                  )}
                </div>
                <h3 className="text-[15px] font-extrabold text-slate-900 mt-1 mb-0 leading-snug break-words">{b.name}</h3>
                <p className="text-xs text-slate-500 m-0 leading-snug break-words">
                  {b.captain} · {b.landingSite}
                </p>
              </div>
              {statusBadge(b.status)}
            </div>

            {incs.length > 0 && (
              <div className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-2">
                <span className="font-bold leading-snug break-words">
                  {incs[0].ref} · {incs[0].type.replace('_', ' ')}
                </span>
                <span className="text-[11px] font-semibold shrink-0">{incs[0].status}</span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-xs pt-0.5">
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                <span className="text-[10px] text-slate-500 block leading-tight break-words">{t('Wahudumu', 'Crew')}</span>
                <b className="font-mono text-slate-900 tabular-nums">{cCount || 1}</b>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                <span className="text-[10px] text-slate-500 block leading-tight break-words">{t('Mafuta', 'Fuel')}</span>
                <b className={`font-mono tabular-nums ${fuelPct < 25 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {b.estimatedFuelL ?? 0}L
                </b>
                <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden mt-1">
                  <div className={`h-full rounded-full ${fuelPct < 25 ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${fuelPct}%` }} />
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                <span className="text-[10px] text-slate-500 block leading-tight break-words">{t('GPS', 'Position')}</span>
                <b className={`text-[10.5px] sm:text-[11px] block leading-tight break-words ${
                  fr.state === 'live' ? 'text-emerald-700' : fr.state === 'stale' ? 'text-amber-700' : 'text-slate-600'
                }`}>
                  {t(fr.labelSw, fr.labelEn)}
                </b>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500 leading-snug break-words">
              {tr ? `${tr.tripNo} · ${tr.targetArea}` : t('Hakuna safari active', 'No active trip')}
            </span>
            <button
              type="button"
              onClick={e => {
                e.stopPropagation()
                openBoat(b.id, incs.length > 0 ? 'location' : 'overview')
              }}
              className="font-bold text-[#0b3a8c] hover:text-[#052d56] hover:underline shrink-0 bg-transparent border-0 p-0 cursor-pointer"
            >
              {t('Fungua Wasifu →', 'Open Profile →')}
            </button>
          </div>
        </div>
      )
    }

    const fleetDirectoryFilterBar = (
      <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-slate-900 m-0">
              {t('Orodha ya Boti', 'Fleet Vessels')}
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
              {filteredFleetBoats.length}/{boats.length}
            </span>
          </div>
          {fleetDisplay === 'map' && (
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              {t('Gusa boti kuonyesha kwenye ramani', 'Click card to focus map')}
            </span>
          )}
        </div>

        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={fleetSearch}
            onChange={e => setFleetSearch(e.target.value)}
            placeholder={t('Tafuta boti, nahodha au mwalo...', 'Search vessel, captain or landing site...')}
            className="input-field !pl-9 py-1.5 text-xs bg-slate-50/70"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: t('Zote', 'All') },
            { id: 'alerts', label: `${t('Tahadhari', 'Alerts')} (${alertCount})` },
            { id: 'sea', label: `${t('Ziwani', 'At Sea')} (${atSeaCount})` },
            { id: 'docked', label: t('Gati / Matengenezo', 'Docked / Maint.') },
          ].map(pill => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFleetFilter(pill.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                fleetFilter === pill.id
                  ? 'bg-[#052d56] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>
    )

    return (
      <div className="page-body animate-fade-slide">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900 m-0">
              {t('Boti, Wahudumu & Ufuatiliaji', 'Boats, Fleet & Live Tracking')}
            </h2>
            <p className="text-xs text-slate-500 m-0 mt-0.5">
              {t('Fungua boti yoyote kuona wahudumu, safari, mafuta, GPS na matukio yake katika sehemu moja.', 'Select any vessel to open its unified profile: crew, trips, fuel, maintenance, GPS and safety.')}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto">
            <div className="grid grid-cols-2 sm:flex bg-slate-200/80 p-0.5 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFleetDisplay('map')}
                className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${fleetDisplay === 'map' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
              >
                <MapIcon size={13} /> {t('Ramani', 'Live Map')}
              </button>
              <button
                type="button"
                onClick={() => setFleetDisplay('list')}
                className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${fleetDisplay === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
              >
                <List size={13} /> {t('Orodha', 'Fleet List')}
              </button>
            </div>
            <button type="button" onClick={openNewBoatModal} className="btn-primary text-xs justify-center whitespace-nowrap">
              <Plus size={14} /> {t('Sajili Boti', 'Register Boat')}
            </button>
          </div>
        </div>

        {/* Fleet KPI Strip */}
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-icon-wrap"><Ship size={20} /></div>
            <div className="kpi-content">
              <small>{t('Jumla ya Boti', 'Registered Fleet')}</small>
              <b className="tabular-nums">{boats.length}</b>
              <span className="kpi-sub">{t('Zote zimeunganishwa', 'Unified boat profiles')}</span>
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-icon-wrap green"><Anchor size={20} /></div>
            <div className="kpi-content">
              <small>{t('Ziko Ziwani Sasa', 'Active At Sea')}</small>
              <b className="tabular-nums">{atSeaCount}</b>
              <span className="kpi-sub">{(s?.boatTrips || []).filter(tr => tr.status === 'Active' || tr.status === 'Overdue').length} {t('safari zinazoendelea', 'active trips')}</span>
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-icon-wrap amber"><ShieldAlert size={20} /></div>
            <div className="kpi-content">
              <small>{t('Tahadhari Wazi', 'Open Alerts')}</small>
              <b className="tabular-nums">{alertCount}</b>
              <span className="kpi-sub">{t('Zinahitaji hatua ya meneja', 'Require manager action')}</span>
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-icon-wrap purple"><Radio size={20} /></div>
            <div className="kpi-content">
              <small>{t('Mawasiliano Hafifu', 'Stale / Offline GPS')}</small>
              <b className="tabular-nums">{staleCount}</b>
              <span className="kpi-sub">{t('Zaidi ya saa 1 bila taarifa', '>1h since last ping')}</span>
            </div>
          </div>
        </div>

        {fleetDisplay === 'map' ? (
          /* Pinned Control Room Split: Sticky Map Area (Left / Top) + Scrollable Vessel Directory (Right / Below) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 xl:col-span-8 sticky top-[58px] md:top-[66px] lg:top-[74px] z-20 rounded-2xl shadow-md lg:shadow-none">
              <FleetMap
                layout="stacked"
                stickyCompactMobile
                selectedBoatId={selectedBoatId}
                onSelectBoat={setSelectedBoatId}
                onOpenBoatProfile={id => openBoat(id, 'overview')}
                onDispatchAssistance={inc => setDispatchIncident(inc)}
                onReportIncident={id => { setSelectedBoatId(id); setIncidentModal(true) }}
              />
            </div>

            <div className="lg:col-span-5 xl:col-span-4 space-y-3">
              {fleetDirectoryFilterBar}

              <div className="space-y-2.5">
                {filteredFleetBoats.map(b => renderBoatCard(b, { mapMode: true }))}
                {filteredFleetBoats.length === 0 && (
                  <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-6 text-center text-xs text-slate-500">
                    {t('Hakuna boti zinazolingana na utafutaji huu.', 'No vessels match your current filter.')}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Full-Width List View */
          <div className="space-y-3">
            {fleetDirectoryFilterBar}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredFleetBoats.map(b => renderBoatCard(b, { mapMode: false }))}
              {filteredFleetBoats.length === 0 && (
                <div className="col-span-full bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center text-xs text-slate-500">
                  {t('Hakuna boti zinazolingana na utafutaji huu.', 'No vessels match your current filter.')}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Shared Modals */}
        <SafetyIncidentModal open={incidentModal} onClose={() => setIncidentModal(false)} defaultBoatId={selectedBoatId} />
        <AssistanceDispatchModal open={Boolean(dispatchIncident)} onClose={() => setDispatchIncident(null)} incident={dispatchIncident} />

        {newBoatModal && (
          <Modal
            title={t('Sajili Boti Mpya', 'Register New Boat')}
            subtitle={t('Unganisha boti, nahodha na kituo cha mwalo (BMU)', 'Link vessel specs, captain and BMU landing site')}
            onClose={() => setNewBoatModal(false)}
            maxWidth="max-w-lg"
          >
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <Field label={t('Kodi ya Boti (mf. MT-012)', 'Boat Code')}>
                  <input type="text" value={newBoatForm.code} onChange={e => setNewBoatForm(f => ({ ...f, code: e.target.value }))} className="input-field font-mono" />
                </Field>
                <Field label={t('Usajili', 'Registration No.')}>
                  <input type="text" value={newBoatForm.regNo} onChange={e => setNewBoatForm(f => ({ ...f, regNo: e.target.value }))} className="input-field font-mono" />
                </Field>
              </div>

              <Field label={t('Jina la Boti *', 'Boat Name *')}>
                <input
                  type="text"
                  placeholder={t('mf. MV Mwanza Star', 'e.g. MV Mwanza Star')}
                  value={newBoatForm.name}
                  onChange={e => setNewBoatForm(f => ({ ...f, name: e.target.value }))}
                  className="input-field font-bold"
                />
              </Field>

              <Field
                label={t('Kituo / Mwalo (BMU) *', 'Landing Site / BMU *')}
                hint={
                  <button
                    type="button"
                    onClick={() => setNewBoatForm(f => ({ ...f, siteMode: f.siteMode === 'new' ? 'existing' : 'new' }))}
                    className="text-blue-700 hover:underline font-bold text-[11px]"
                  >
                    {newBoatForm.siteMode === 'new' ? t('Chagua uliopo', 'Pick existing') : t('+ Unda Mwalo Mpya', '+ New Landing Site')}
                  </button>
                }
              >
                {newBoatForm.siteMode === 'existing' ? (
                  <select
                    value={newBoatForm.landingSite}
                    onChange={e => {
                      if (e.target.value === '__NEW_SITE__') {
                        setNewBoatForm(f => ({ ...f, siteMode: 'new', newLandingSite: '' }))
                      } else {
                        setNewBoatForm(f => ({ ...f, landingSite: e.target.value }))
                      }
                    }}
                    className="input-field"
                  >
                    {allLandingSites.map(st => <option key={st} value={st}>{st}</option>)}
                    <option value="__NEW_SITE__">+ {t('Unda Kituo / Mwalo Mpya...', 'Create New BMU Site...')}</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder={t('Andika jina la mwalo mpya (mf. Sengerema BMU)...', 'Enter new BMU landing site...')}
                    value={newBoatForm.newLandingSite}
                    onChange={e => setNewBoatForm(f => ({ ...f, newLandingSite: e.target.value }))}
                    className="input-field font-semibold"
                  />
                )}
              </Field>

              <Field
                label={t('Nahodha / Mmiliki', 'Captain / Owner')}
                hint={
                  (s?.suppliers || []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setNewBoatForm(f => ({ ...f, captainMode: f.captainMode === 'existing' ? 'new' : 'existing' }))}
                      className="text-blue-700 hover:underline font-bold text-[11px]"
                    >
                      {newBoatForm.captainMode === 'existing' ? t('+ Andika Nahodha Mpya', '+ New Captain') : t('Chagua mvuvi aliyepo', 'Pick existing fisher')}
                    </button>
                  )
                }
              >
                {newBoatForm.captainMode === 'existing' && (s?.suppliers || []).length > 0 ? (
                  <select
                    value={newBoatForm.captainSupId}
                    onChange={e => setNewBoatForm(f => ({ ...f, captainSupId: e.target.value }))}
                    className="input-field font-semibold"
                  >
                    {(s?.suppliers || []).map(sup => (
                      <option key={sup.id} value={sup.id}>{sup.name} ({sup.phone || sup.no})</option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      placeholder={t('Jina la Nahodha', 'Captain Full Name')}
                      value={newBoatForm.captain}
                      onChange={e => setNewBoatForm(f => ({ ...f, captain: e.target.value }))}
                      className="input-field"
                    />
                    <input
                      type="tel"
                      placeholder={t('Simu (+255 7XX...)', 'Phone (+255 7XX...)')}
                      value={newBoatForm.captainPhone}
                      onChange={e => setNewBoatForm(f => ({ ...f, captainPhone: e.target.value }))}
                      className="input-field font-mono"
                    />
                  </div>
                )}
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Field label={t('Aina ya Injini', 'Engine Model')}>
                  <input
                    type="text"
                    value={newBoatForm.engine}
                    onChange={e => setNewBoatForm(f => ({ ...f, engine: e.target.value }))}
                    className="input-field"
                  />
                </Field>
                <Field label={t('Umiliki wa Boti', 'Ownership Type')}>
                  <select
                    value={newBoatForm.ownerType}
                    onChange={e => setNewBoatForm(f => ({ ...f, ownerType: e.target.value }))}
                    className="input-field"
                  >
                    <option value="Company-managed">{t('Boti ya Kampuni', 'Company-managed')}</option>
                    <option value="Independent Owner">{t('Mmiliki Huru / Mvuvi', 'Independent Owner')}</option>
                  </select>
                </Field>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setNewBoatModal(false)} className="btn-secondary justify-center">{t('Ghairi', 'Cancel')}</button>
                <button type="button" disabled={!newBoatForm.name.trim()} onClick={handleRegisterBoat} className="btn-primary justify-center">{t('Sajili Boti', 'Save Boat')}</button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    )
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 2: UNIFIED BOAT / MTUBWI PROFILE
  // ═══════════════════════════════════════════════════════════════════════════
  const fuelPct = Math.min(100, Math.round(((boat.estimatedFuelL ?? 0) / (boat.fuelTankCapacityL || 120)) * 100))

  return (
    <div className="page-body animate-fade-slide">
      {/* Back to Fleet + Boat Quick Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center justify-between gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setViewMode('fleet')}
            className="btn-secondary text-xs py-2 sm:py-1.5 px-3 whitespace-nowrap"
          >
            <ChevronLeft size={15} />
            <span>{t('Orodha ya Boti', 'All Fleet & Map')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sessionStorage.setItem('ft_captain_boat', boat.id)
              go('captain')
            }}
            className="sm:hidden btn-secondary text-xs py-2 px-3 whitespace-nowrap border-teal-200 bg-teal-50/70 text-teal-900"
          >
            <Smartphone size={14} />
            <span>{t('Nahodha', 'Captain')}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={boat.id}
            onChange={e => openBoat(e.target.value, profileTab)}
            className="input-field py-2 sm:py-1.5 text-xs font-bold w-full sm:w-auto sm:min-w-[230px]"
          >
            {boats.map(b => (
              <option key={b.id} value={b.id}>{b.code || b.regNo} · {b.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              sessionStorage.setItem('ft_captain_boat', boat.id)
              go('captain')
            }}
            className="hidden sm:inline-flex btn-secondary text-xs py-1.5 px-3 whitespace-nowrap"
          >
            <Smartphone size={14} />
            <span>{t('Skrini ya Nahodha', 'Captain Mobile')}</span>
          </button>
        </div>
      </div>

      {/* Unified Boat Header Card (Section 3 Required Summary) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 shadow-sm space-y-3.5 sm:space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3.5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs sm:text-sm font-extrabold px-2.5 py-1 rounded-lg bg-[#052d56] text-white shrink-0">
                {boat.code || boat.regNo}
              </span>
              <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 m-0 leading-snug break-words">{boat.name}</h2>
              {statusBadge(boat.status)}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
              <span>{t('Usajili:', 'Reg:')} <b className="font-mono text-slate-800">{boat.regNo}</b></span>
              <span aria-hidden="true">·</span>
              <span>{boat.ownerType}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1"><MapPin size={12} className="text-blue-700 shrink-0" /> {boat.landingSite}</span>
              {boatSeason && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{boatSeason.name}</span>
                </>
              )}
            </div>
          </div>

          {/* Primary Actions on Boat */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
            <button
              type="button"
              onClick={() => { setTripToClose(activeTrip); setTripModal(true) }}
              className="btn-secondary text-xs justify-center whitespace-nowrap"
            >
              {activeTrip ? <Flag size={14} className="text-emerald-600 shrink-0" /> : <Play size={14} className="text-blue-700 shrink-0" />}
              <span>{activeTrip ? t('Maliza Safari', 'End Trip') : t('Anzisha Safari', 'Start Trip')}</span>
            </button>
            <button type="button" onClick={() => setFuelModal(true)} className="btn-primary text-xs justify-center whitespace-nowrap">
              <FuelIcon size={14} className="shrink-0" /> <span>{t('Toa Mafuta', 'Issue Fuel')}</span>
            </button>
            <button type="button" onClick={() => setIncidentModal(true)} className="btn-accent text-xs col-span-2 sm:col-span-1 justify-center whitespace-nowrap">
              <ShieldAlert size={14} className="shrink-0" /> <span>{t('Ripoti Tukio', 'Report Incident')}</span>
            </button>
          </div>
        </div>

        {/* Key Metrics Strip (Captain, Trip, GPS Age, Fuel, Alerts) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-2.5 pt-2.5 border-t border-slate-100 text-xs">
          <button
            type="button"
            onClick={() => setProfileTab('crew')}
            className="p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200/70 hover:border-blue-300 text-left transition min-w-0 flex flex-col justify-between"
          >
            <div>
              <span className="text-[10.5px] text-slate-500 block leading-tight break-words">{t('Nahodha & Wahudumu', 'Captain & Crew')}</span>
              <b className="text-slate-900 block leading-snug break-words mt-0.5">{boat.captain}</b>
            </div>
            <div className="flex items-center justify-between gap-1 mt-1 text-[10.5px]">
              <span className="text-slate-500 tabular-nums leading-tight break-words">
                {activeCrew.length || 1} {t('hai', 'crew')} · {boatMemberAccounts.length} {t('ak.', 'accts')}
              </span>
              <span className="text-blue-700 font-bold shrink-0">{t('Akaunti →', 'Accounts →')}</span>
            </div>
          </button>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 min-w-0 flex flex-col justify-between">
            <div>
              <span className="text-[10.5px] text-slate-500 block leading-tight break-words">{t('Safari ya Sasa', 'Current Trip')}</span>
              <b className="font-mono text-slate-900 block leading-snug break-words mt-0.5 tabular-nums">{activeTrip ? activeTrip.tripNo : t('Hakuna', 'Docked')}</b>
            </div>
            <span className="text-[10.5px] text-slate-500 leading-tight break-words block mt-1">{activeTrip ? activeTrip.targetArea : t('Tayari kwa safari', 'Ready at pier')}</span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 min-w-0 flex flex-col justify-between">
            <div>
              <span className="text-[10.5px] text-slate-500 block leading-tight break-words">{t('GPS ya Mwisho', 'Last GPS & Age')}</span>
              <b className={`block leading-snug break-words mt-0.5 ${
                freshness.state === 'live' ? 'text-emerald-700' : freshness.state === 'stale' ? 'text-amber-700' : 'text-slate-800'
              }`}>
                {t(freshness.labelSw, freshness.labelEn)}
              </b>
            </div>
            <span className="font-mono text-[10px] text-slate-500 block leading-tight break-words tabular-nums mt-1">
              {latestLoc ? `${latestLoc.lat.toFixed(3)}, ${latestLoc.lng.toFixed(3)} · ±${latestLoc.accuracyM}m` : '—'}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 min-w-0 flex flex-col justify-between">
            <div>
              <span className="text-[10.5px] text-slate-500 block leading-tight break-words">{t('Hali ya Mafuta', 'Fuel Status')}</span>
              <b className={`font-mono block mt-0.5 tabular-nums leading-snug break-words ${fuelPct < 25 ? 'text-rose-600' : 'text-slate-900'}`}>
                {boat.estimatedFuelL ?? 0}L / {boat.fuelTankCapacityL || 120}L ({fuelPct}%)
              </b>
            </div>
            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-1.5">
              <div className={`h-full rounded-full ${fuelPct < 25 ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${fuelPct}%` }} />
            </div>
          </div>

          <div className={`p-2.5 rounded-xl border col-span-2 sm:col-span-1 min-w-0 flex sm:flex-col items-center sm:items-stretch justify-between gap-2 ${openIncidents.length > 0 ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200/70'}`}>
            <div className="min-w-0">
              <span className="text-[10.5px] text-slate-500 block leading-tight break-words">{t('Tahadhari za Usalama', 'Safety Alerts')}</span>
              <b className={`block mt-0.5 ${openIncidents.length > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                {openIncidents.length > 0 ? `${openIncidents.length} ${t('Wazi', 'Open Alert')}` : t('Salama (0)', 'All Clear')}
              </b>
            </div>
            {openIncidents.length > 0 ? (
              <button
                type="button"
                onClick={() => setDispatchIncident(openIncidents[0])}
                className="text-[11px] font-bold text-rose-800 underline whitespace-nowrap shrink-0 text-left sm:mt-0.5"
              >
                {openIncidents[0].ref} · {t('Tuma Msaada', 'Dispatch')}
              </button>
            ) : (
              <span className="text-[11px] text-slate-500 whitespace-nowrap">{t('Hakuna dharura', 'Nominal')}</span>
            )}
          </div>
        </div>
      </section>

      {/* Consistent 9-Tab Navigation */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar bg-white border border-slate-200 rounded-2xl p-1.5 shadow-sm">
        {BOAT_TABS.map(tb => {
          const Icon = tb.icon
          const active = profileTab === tb.id
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setProfileTab(tb.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                active ? 'bg-[#052d56] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon size={14} />
              <span>{t(tb.label[0], tb.label[1])}</span>
              {tb.id === 'location' && openIncidents.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                  {openIncidents.length}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* TAB CONTENT */}
      {profileTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 panel">
            <div className="panel-header">
              <h3>{t('Maelezo ya Boti & Kifaa cha GPS', 'Vessel Specifications & Tracking Device')}</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500 block">{t('Aina ya Boti', 'Vessel Type')}</span>
                <b className="text-slate-900 mt-0.5 block">{boat.boatType}</b>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500 block">{t('Injini', 'Engine')}</span>
                <b className="text-slate-900 mt-0.5 block">{boat.engine} ({boat.engineHours || 0} hrs)</b>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500 block">{t('Uwezo wa Samaki', 'Fish Hold Capacity')}</span>
                <b className="font-mono text-slate-900 mt-0.5 block">{f(boat.capacityKg || 1500)} kg</b>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500 block">{t('Kifaa cha Ufuatiliaji', 'Tracking Device')}</span>
                <b className="font-mono text-slate-900 mt-0.5 block">{boat.trackerDeviceId || 'PWA-GPS'}</b>
                <span className="text-[11px] text-slate-500">{boat.trackerType || 'Captain Phone PWA'}</span>
              </div>
            </div>
            {boat.notes && (
              <p className="text-xs text-slate-600 m-0 p-3 rounded-xl bg-slate-50 border border-slate-200/70">{boat.notes}</p>
            )}
          </div>

          <div className="lg:col-span-5 panel">
            <div className="panel-header">
              <h3>{t('Tahadhari & Hatua za Haraka', 'Active Status & Quick Actions')}</h3>
            </div>
            {openIncidents.length > 0 ? (
              <div className="space-y-2.5">
                {openIncidents.map(inc => (
                  <div key={inc.id} className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <b className="font-mono text-rose-900">{inc.ref} · {inc.type.replace('_', ' ').toUpperCase()}</b>
                      <Badge variant="red">{inc.status}</Badge>
                    </div>
                    <p className="text-rose-900 m-0">{inc.description}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap gap-2 pt-1">
                      {inc.status === 'Reported' && (
                        <button type="button" onClick={() => a.acknowledgeIncident(inc.id)} className="btn-secondary w-full lg:w-auto justify-center min-h-[40px] text-xs py-1.5 px-3">
                          {t('Kubali Taarifa', 'Acknowledge')}
                        </button>
                      )}
                      <button type="button" onClick={() => setDispatchIncident(inc)} className="btn-primary w-full lg:w-auto justify-center min-h-[40px] text-xs py-1.5 px-3">
                        {t('Tuma Boti ya Msaada', 'Dispatch Assistance')}
                      </button>
                      <button type="button" onClick={() => go('safety')} className="btn-secondary w-full lg:w-auto justify-center min-h-[40px] text-xs py-1.5 px-3">
                        {t('Fungua Control Room', 'Open Safety Desk')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900">
                <b>{t('Hakuna tukio la dharura kwenye boti hii.', 'No active safety incidents for this vessel.')}</b>
              </div>
            )}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 pt-1">
              <a href={`tel:${(boat.captainPhone || '').replace(/\s+/g, '')}`} className="btn-secondary justify-center min-h-[42px] text-xs no-underline">
                <Phone size={13} /> {t('Piga Nahodha', 'Call Captain')}
              </a>
              <button type="button" onClick={handleCapturePing} disabled={pingingGps} className="btn-secondary justify-center min-h-[42px] text-xs">
                <Navigation size={13} /> {pingingGps ? t('Inanasa...', 'Capturing...') : t('Nasa GPS Sasa', 'Ping GPS Now')}
              </button>
            </div>
          </div>
        </div>
      )}

      {profileTab === 'crew' && (
        <div className="space-y-4">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3>{t('Wahudumu Waliopangwa & Akaunti Zao', 'Assigned Crew & Individual Accounts')}</h3>
                <p>{t('Bonyeza mhudumu yeyote kufungua akaunti yake kamili (samaki, mafuta, kibalua na malipo).', 'Click any crew member to open their full individual fisherman account, ledger, and contracts.')}</p>
              </div>
              <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                <button type="button" onClick={() => setProfileTab('accounts')} className="btn-secondary justify-center min-h-[40px] text-xs">
                  <Wallet size={14} /> <span>{t('Akaunti Zote', 'All Accounts')} ({boatMemberAccounts.length})</span>
                </button>
                <button type="button" onClick={() => setCrewModal(true)} className="btn-primary justify-center min-h-[40px] text-xs">
                  <Plus size={14} /> <span>{t('Panga Mhudumu', 'Assign Crew')}</span>
                </button>
              </div>
            </div>
            {/* Mobile Crew Cards (< md) */}
            <div className="md:hidden space-y-2.5">
              {crewAll.map(c => {
                const acct = resolveFishermanAccount(s, {
                  assignment: c,
                  boatId: boat.id,
                  supId: c.supId,
                  name: c.fishermanName,
                  phone: c.phone,
                  nida: c.nida,
                })
                return (
                  <div
                    key={`mob-c-${c.id}`}
                    onClick={() => setAccountTarget({ assignment: c, boatId: boat.id, supId: c.supId, name: c.fishermanName, phone: c.phone, nida: c.nida })}
                    className="mobile-card flex flex-col gap-2 cursor-pointer active:scale-[0.99] transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <b className="text-sm text-slate-900 block leading-snug break-words">{c.fishermanName}</b>
                        <span className="text-[11px] text-blue-700 font-semibold block leading-snug break-words">
                          {c.position} · {c.accountType}
                        </span>
                        {c.rateAgreement && (
                          <span className="text-[10.5px] text-slate-500 block leading-snug break-words">{c.rateAgreement}</span>
                        )}
                      </div>
                      <Badge variant={c.status === 'Active' ? 'green' : 'neutral'}>{c.status}</Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2 border border-slate-100">
                      <div className="min-w-0">
                        <span className="text-[10px] text-slate-500 block">{t('Simu & Kipindi', 'Phone & Period')}</span>
                        <span className="font-mono text-[11px] text-slate-800 block break-words">{c.phone || '—'}</span>
                        <span className="font-mono text-[10px] text-slate-500 block break-words">{c.startDate} → {c.endDate || t('Sasa', 'Present')}</span>
                      </div>
                      <div className="text-right min-w-0">
                        <span className="text-[10px] text-slate-500 block">{t('Salio Binafsi', 'Personal Bal')}</span>
                        <b className={`font-mono text-xs tabular-nums ${acct.netPersonalBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {tzs(acct.netPersonalBalance)}
                        </b>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation()
                          setAccountTarget({ assignment: c, boatId: boat.id, supId: c.supId, name: c.fishermanName, phone: c.phone, nida: c.nida })
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white text-xs font-bold transition"
                      >
                        {t('Fungua Akaunti', 'Open Account')} <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>
                )
              })}
              {crewAll.length === 0 && (
                <div className="text-center text-slate-400 py-6 text-xs">{t('Hakuna wahudumu bado.', 'No crew assignments yet.')}</div>
              )}
            </div>

            <div className="hidden md:block">
              <DataTable
                data={crewAll}
                getRowId={r => r.id}
                filterTitle={t('Wahudumu Waliopangwa', 'Assigned Crew Roster')}
                filterSubtitle={t('Bonyeza mhudumu kufungua akaunti yake kamili', 'Click any crew member to open their full personal account')}
                searchPlaceholder={t('Tafuta jina, simu au cheo...', 'Search fisherman, phone, or position...')}
                searchAccessor={c => `${c.fishermanName} ${c.position} ${c.accountType} ${c.phone || ''} ${c.rateAgreement || ''}`}
                filters={[
                  {
                    key: 'status',
                    label: t('Hali', 'Status'),
                    allLabel: t('Hali Zote', 'All Status'),
                    accessor: c => c.status,
                  },
                  {
                    key: 'accountType',
                    label: t('Aina', 'Type'),
                    allLabel: t('Aina Zote', 'All Types'),
                    accessor: c => c.accountType,
                  },
                ]}
                dateAccessor={c => c.startDate}
                dateLabel={t('Tarehe ya Kuanza', 'Start date')}
                onRowClick={c => setAccountTarget({ assignment: c, boatId: boat.id, supId: c.supId, name: c.fishermanName, phone: c.phone, nida: c.nida })}
                emptyText={t('Hakuna wahudumu bado.', 'No crew assignments yet.')}
                compact
                columns={[
                  {
                    id: 'fisherman',
                    header: t('Jina la Mvuvi', 'Fisherman'),
                    accessorFn: c => c.fishermanName,
                    cell: ({ row }) => {
                      const c = row.original
                      return <TableStack title={c.fishermanName} sub={c.rateAgreement || c.phone || '—'} />
                    },
                  },
                  {
                    id: 'position',
                    header: t('Cheo', 'Position'),
                    accessorKey: 'position',
                  },
                  {
                    id: 'accountType',
                    header: t('Aina', 'Type'),
                    accessorKey: 'accountType',
                  },
                  {
                    id: 'phone',
                    header: t('Simu', 'Phone'),
                    accessorFn: c => c.phone || '—',
                    cell: ({ row }) => <span className="font-mono text-xs text-slate-700">{row.original.phone || '—'}</span>,
                  },
                  {
                    id: 'period',
                    header: t('Tarehe', 'Period'),
                    accessorFn: c => c.startDate,
                    cell: ({ row }) => {
                      const c = row.original
                      return <span className="font-mono text-xs text-slate-600">{c.startDate} {c.endDate ? `→ ${c.endDate}` : '→ Present'}</span>
                    },
                  },
                  {
                    id: 'status',
                    header: t('Hali', 'Status'),
                    accessorKey: 'status',
                    cell: ({ row }) => <Badge variant={row.original.status === 'Active' ? 'green' : 'neutral'}>{row.original.status}</Badge>,
                  },
                  {
                    id: 'balance',
                    header: t('Salio Binafsi', 'Personal Bal'),
                    meta: { align: 'right', nowrap: true },
                    accessorFn: c => resolveFishermanAccount(s, {
                      assignment: c,
                      boatId: boat.id,
                      supId: c.supId,
                      name: c.fishermanName,
                      phone: c.phone,
                      nida: c.nida,
                    }).netPersonalBalance,
                    cell: ({ getValue }) => {
                      const bal = getValue()
                      return (
                        <span className={`font-mono font-bold tabular-nums ${bal < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {tzs(bal)}
                        </span>
                      )
                    },
                  },
                  {
                    id: 'actions',
                    header: t('Akaunti', 'Account'),
                    enableSorting: false,
                    meta: { align: 'right', nowrap: true },
                    cell: ({ row }) => {
                      const c = row.original
                      return (
                        <TableViewBtn
                          label={t('Akaunti', 'Account')}
                          onClick={() => setAccountTarget({ assignment: c, boatId: boat.id, supId: c.supId, name: c.fishermanName, phone: c.phone, nida: c.nida })}
                        />
                      )
                    },
                  },
                ]}
              />
            </div>
            {pastCrew.length > 0 && (
              <p className="text-xs text-slate-500 m-0">
                {t(`Historia ya wahudumu waliopita (${pastCrew.length}) imehifadhiwa.`, `${pastCrew.length} historical crew assignment(s) preserved.`)}
              </p>
            )}
          </div>

          {boatKibalua.length > 0 && (
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3>{t('Vibarua wa Muda Kwenye Boti Hii (Kibalua)', 'Casual Day-Workers on This Vessel')}</h3>
                  <p>{t('Bonyeza jina la kibarua kufungua akaunti na malipo yake.', 'Click any casual fisher to view their full account and settlement.')}</p>
                </div>
              </div>

              {/* Mobile Boat Kibalua Cards */}
              <div className="md:hidden space-y-2.5">
                {boatKibalua.map(k => {
                  const gross = k.grossPayable || k.dailyRate * k.durationDays
                  const rem = k.remainingPayable ?? (gross - (k.advancePaid || 0))
                  return (
                    <div
                      key={`mob-k-${k.id}`}
                      onClick={() => setAccountTarget({ kibalua: k, boatId: boat.id, name: k.fishermanName, phone: k.phone })}
                      className="mobile-card flex flex-col gap-2 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <b className="text-sm text-slate-900 block leading-snug break-words">{k.fishermanName}</b>
                          <span className="font-mono text-[11px] text-slate-500 block">
                            {k.no || 'KIB-' + k.id.slice(0, 6)} · {k.durationDays}d ({k.startDate} → {k.endDate})
                          </span>
                        </div>
                        <Badge variant={k.status === 'Active' ? 'amber' : 'green'}>{k.status}</Badge>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-xl p-2 border border-slate-100">
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-500 block">{t('Jumla', 'Gross')}</span>
                          <b className="font-mono text-slate-900 tabular-nums break-words block">{tzs(gross)}</b>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-500 block">{t('Advance', 'Adv')}</span>
                          <b className="font-mono text-rose-600 tabular-nums break-words block">-{tzs(k.advancePaid || 0)}</b>
                        </div>
                        <div className="min-w-0 text-right">
                          <span className="text-[10px] text-slate-500 block">{t('Salio', 'Due')}</span>
                          <b className="font-mono text-blue-700 tabular-nums break-words block">{tzs(rem)}</b>
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation()
                            setAccountTarget({ kibalua: k, boatId: boat.id, name: k.fishermanName, phone: k.phone })
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white text-xs font-bold transition"
                        >
                          {t('Fungua Akaunti', 'Open Account')} <ChevronRight size={13} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="hidden md:block">
                <DataTable
                  data={boatKibalua}
                  getRowId={r => r.id}
                  showFilters={false}
                  compact
                  pageSize={5}
                  onRowClick={k => setAccountTarget({ kibalua: k, boatId: boat.id, name: k.fishermanName, phone: k.phone })}
                  columns={[
                    {
                      id: 'name',
                      header: t('Jina & Namba', 'Name & Code'),
                      accessorFn: k => k.fishermanName,
                      cell: ({ row }) => {
                        const k = row.original
                        return <TableStack title={k.fishermanName} sub={k.no || 'KIB-' + k.id.slice(0, 6)} />
                      },
                    },
                    {
                      id: 'period',
                      header: t('Kipindi', 'Period'),
                      accessorFn: k => k.startDate,
                      cell: ({ row }) => {
                        const k = row.original
                        return <span className="font-mono text-xs text-slate-700">{k.durationDays}d · {k.startDate} → {k.endDate}</span>
                      },
                    },
                    {
                      id: 'gross',
                      header: t('Jumla', 'Gross'),
                      meta: { align: 'right', nowrap: true },
                      accessorFn: k => k.grossPayable || k.dailyRate * k.durationDays,
                      cell: ({ getValue }) => <span className="font-mono tabular-nums">{tzs(getValue())}</span>,
                    },
                    {
                      id: 'advance',
                      header: t('Advance', 'Advance'),
                      meta: { align: 'right', nowrap: true },
                      accessorFn: k => k.advancePaid || 0,
                      cell: ({ getValue }) => <span className="font-mono text-rose-600 tabular-nums">-{tzs(getValue())}</span>,
                    },
                    {
                      id: 'due',
                      header: t('Salio', 'Net Due'),
                      meta: { align: 'right', nowrap: true },
                      accessorFn: k => {
                        const gross = k.grossPayable || k.dailyRate * k.durationDays
                        return k.remainingPayable ?? (gross - (k.advancePaid || 0))
                      },
                      cell: ({ getValue }) => <span className="font-mono font-bold text-blue-700 tabular-nums">{tzs(getValue())}</span>,
                    },
                    {
                      id: 'status',
                      header: t('Hali', 'Status'),
                      accessorKey: 'status',
                      cell: ({ row }) => <Badge variant={row.original.status === 'Active' ? 'amber' : 'green'}>{row.original.status}</Badge>,
                    },
                    {
                      id: 'actions',
                      header: t('Akaunti', 'Account'),
                      enableSorting: false,
                      meta: { align: 'right', nowrap: true },
                      cell: ({ row }) => {
                        const k = row.original
                        return (
                          <TableViewBtn
                            label={t('Akaunti', 'Account')}
                            onClick={() => setAccountTarget({ kibalua: k, boatId: boat.id, name: k.fishermanName, phone: k.phone })}
                          />
                        )
                      },
                    },
                  ]}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {profileTab === 'trips' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>{t('Safari za Boti (Kuondoka & Kurejea)', 'Vessel Trips & Operations')}</h3>
              <p>{t('Safari zote za uvuvi zilizounganishwa na wahudumu, mafuta, GPS na samaki.', 'All departures and returns linked to crew, fuel, GPS & catch.')}</p>
            </div>
            <button type="button" onClick={() => { setTripToClose(activeTrip); setTripModal(true) }} className="btn-primary text-xs">
              {activeTrip ? <Flag size={14} /> : <Plus size={14} />}
              {activeTrip ? t('Maliza Safari ya Sasa', 'Complete Active Trip') : t('Anzisha Safari Mpya', 'Start New Trip')}
            </button>
          </div>

          {/* Mobile Trips Cards */}
          <div className="md:hidden space-y-2.5">
            {boatTrips.map(tr => (
              <div key={`mob-tr-${tr.id}`} className="mobile-card flex flex-col gap-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <b className="font-mono text-sm text-[#052d56] block">{tr.tripNo}</b>
                    <span className="text-slate-700 font-semibold block leading-snug break-words">{tr.targetArea}</span>
                    <span className="font-mono text-[10.5px] text-slate-400">{fmtT(tr.departedAt)}</span>
                  </div>
                  <Badge variant={tr.status === 'Active' ? 'blue' : tr.status === 'Overdue' ? 'red' : 'green'}>
                    {tr.status}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-xl p-2 border border-slate-100">
                  <div>
                    <span className="text-[10px] text-slate-500 block">{t('Wahudumu', 'Crew')}</span>
                    <b className="font-mono text-slate-900 tabular-nums">{tr.crewCount}</b>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">{t('Mafuta', 'Fuel')}</span>
                    <b className="font-mono text-slate-900 tabular-nums">{tr.fuelIssuedL} L</b>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 block">{t('Samaki', 'Catch')}</span>
                    <b className="font-mono text-emerald-700 tabular-nums">{f(tr.estimatedCatchKg)} kg</b>
                  </div>
                </div>
              </div>
            ))}
            {boatTrips.length === 0 && (
              <div className="text-center text-slate-400 py-6 text-xs">{t('Hakuna safari zilizorekodiwa.', 'No trips recorded yet.')}</div>
            )}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={boatTrips}
              getRowId={r => r.id}
              filterTitle={t('Orodha ya Safari', 'Vessel Trips Ledger')}
              filterSubtitle={t('Chuja safari za uvuvi kwa eneo au hali', 'Search and filter vessel departures by sector or status')}
              searchPlaceholder={t('Tafuta namba ya safari au eneo...', 'Search trip no or target sector...')}
              searchAccessor={tr => `${tr.tripNo} ${tr.targetArea} ${tr.status}`}
              filters={[
                {
                  key: 'status',
                  label: t('Hali', 'Status'),
                  allLabel: t('Hali Zote', 'All Status'),
                  accessor: tr => tr.status,
                },
              ]}
              dateAccessor={tr => tr.departedAt}
              dateLabel={t('Kuondoka', 'Departed')}
              compact
              emptyText={t('Hakuna safari zilizorekodiwa.', 'No trips recorded yet.')}
              columns={[
                {
                  id: 'tripNo',
                  header: t('Namba', 'Trip No'),
                  accessorKey: 'tripNo',
                  cell: ({ row }) => <TableCode>{row.original.tripNo}</TableCode>,
                },
                {
                  id: 'targetArea',
                  header: t('Eneo Lengwa', 'Target Sector'),
                  accessorKey: 'targetArea',
                },
                {
                  id: 'departedAt',
                  header: t('Kuondoka', 'Departed'),
                  accessorKey: 'departedAt',
                  cell: ({ row }) => <span className="font-mono text-xs text-slate-600">{fmtT(row.original.departedAt)}</span>,
                },
                {
                  id: 'crewCount',
                  header: t('Wahudumu', 'Crew'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'crewCount',
                  cell: ({ row }) => <span className="font-mono tabular-nums">{row.original.crewCount}</span>,
                },
                {
                  id: 'fuelIssuedL',
                  header: t('Mafuta', 'Fuel'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'fuelIssuedL',
                  cell: ({ row }) => <span className="font-mono tabular-nums">{row.original.fuelIssuedL} L</span>,
                },
                {
                  id: 'estimatedCatchKg',
                  header: t('Samaki (kg)', 'Catch (kg)'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'estimatedCatchKg',
                  cell: ({ row }) => <span className="font-mono font-bold tabular-nums">{f(row.original.estimatedCatchKg)}</span>,
                },
                {
                  id: 'status',
                  header: t('Hali', 'Status'),
                  accessorKey: 'status',
                  cell: ({ row }) => (
                    <Badge variant={row.original.status === 'Active' ? 'blue' : row.original.status === 'Overdue' ? 'red' : 'green'}>
                      {row.original.status}
                    </Badge>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {profileTab === 'fuel' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>{t('Mafuta ya Boti (Rekodi za Fuel Management)', 'Fuel Issues & Consumption')}</h3>
              <p>{t('Hutumia fomu na rekodi ileile ya Mafuta — pamoja na mafuta ya msaada wa dharura.', 'Powered by the single authoritative Fuel Management ledger.')}</p>
            </div>
            <button type="button" onClick={() => setFuelModal(true)} className="btn-primary text-xs">
              <FuelIcon size={14} /> {t('Toa Mafuta kwa Boti Hii', 'Issue Fuel to Boat')}
            </button>
          </div>

          {/* Mobile Fuel Cards */}
          <div className="md:hidden space-y-2.5">
            {boatFuel.map(fi => (
              <div key={`mob-fi-${fi.id}`} className="mobile-card flex flex-col gap-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <b className="font-mono text-sm text-[#052d56] block">{fi.no}</b>
                    <span className="font-mono text-[11px] text-slate-500">{fi.date} · {fi.arrangement}</span>
                  </div>
                  <Badge variant={fi.incidentId ? 'red' : fi.tripId ? 'blue' : 'neutral'}>
                    {fi.incidentId ? 'Incident' : fi.tripId ? 'Trip' : 'Standard'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                  <div>
                    <span className="text-[10px] text-slate-500 block">{fi.fuel}</span>
                    <b className="font-mono text-slate-900 tabular-nums">{f(fi.litres)} L</b>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 block">{t('Jumla', 'Total')}</span>
                    <b className="font-mono text-slate-900 tabular-nums">{tzs(fi.total)}</b>
                  </div>
                </div>
              </div>
            ))}
            {boatFuel.length === 0 && (
              <div className="text-center text-slate-400 py-6 text-xs">{t('Hakuna mafuta yaliyotolewa bado.', 'No fuel issued yet.')}</div>
            )}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={boatFuel}
              getRowId={r => r.id}
              filterTitle={t('Mafuta ya Boti', 'Vessel Fuel Ledger')}
              filterSubtitle={t('Chuja rekodi za mafuta kwa namba, aina au utaratibu', 'Filter fuel issues by receipt #, fuel type, or payment arrangement')}
              searchPlaceholder={t('Tafuta risiti ya mafuta...', 'Search fuel receipt #...')}
              searchAccessor={fi => `${fi.no} ${fi.fuel} ${fi.arrangement}`}
              filters={[
                {
                  key: 'fuel',
                  label: t('Aina', 'Fuel'),
                  allLabel: t('Aina Zote', 'All Fuel'),
                  accessor: fi => fi.fuel,
                },
                {
                  key: 'link',
                  label: t('Kiungo', 'Link'),
                  allLabel: t('Viungo Vyote', 'All Links'),
                  accessor: fi => (fi.incidentId ? 'Incident' : fi.tripId ? 'Trip' : 'Standard'),
                },
              ]}
              dateAccessor={fi => fi.date}
              dateLabel={t('Tarehe', 'Date')}
              compact
              emptyText={t('Hakuna mafuta yaliyotolewa bado.', 'No fuel issued yet.')}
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
                  id: 'fuel',
                  header: t('Aina', 'Fuel'),
                  accessorKey: 'fuel',
                  cell: ({ row }) => <Badge variant={row.original.fuel === 'Petrol' ? 'amber' : 'blue'}>{row.original.fuel}</Badge>,
                },
                {
                  id: 'litres',
                  header: t('Lita', 'Litres'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'litres',
                  cell: ({ row }) => <span className="font-mono font-bold tabular-nums">{f(row.original.litres)} L</span>,
                },
                {
                  id: 'total',
                  header: t('Jumla', 'Total'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'total',
                  cell: ({ row }) => <span className="font-mono font-semibold tabular-nums">{tzs(row.original.total)}</span>,
                },
                {
                  id: 'arrangement',
                  header: t('Utaratibu', 'Arrangement'),
                  accessorKey: 'arrangement',
                },
                {
                  id: 'link',
                  header: t('Kiungo', 'Link'),
                  accessorFn: fi => (fi.incidentId ? 'Incident' : fi.tripId ? 'Trip' : 'Standard'),
                  cell: ({ getValue }) => <span className="text-xs font-mono text-slate-600">{getValue()}</span>,
                },
              ]}
            />
          </div>
        </div>
      )}

      {profileTab === 'maint' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>{t('Matengenezo na Gharama za Boti', 'Maintenance Work Orders & Costs')}</h3>
              <p>{t('Kazi zote za ukarabati na vipuri vya boti hii.', 'All work orders and spare parts linked to this vessel.')}</p>
            </div>
            <button type="button" onClick={() => setWorkOrderModal(true)} className="btn-primary text-xs">
              <Wrench size={14} /> {t('Fungua Work Order', 'Log Work Order')}
            </button>
          </div>

          {/* Mobile Maintenance Cards */}
          <div className="md:hidden space-y-2.5">
            {boatMaint.map(wo => (
              <div key={`mob-wo-${wo.id}`} className="mobile-card flex flex-col gap-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] font-bold text-[#052d56] block">{wo.no} · {wo.date}</span>
                    <b className="text-sm text-slate-900 block leading-snug break-words">{wo.title}</b>
                  </div>
                  <Badge variant={wo.status === 'Completed' ? 'green' : 'amber'}>{wo.status}</Badge>
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                  <span className="text-slate-600 leading-snug break-words">{t('Fundi:', 'Mech:')} <b className="text-slate-800">{wo.mechanic}</b></span>
                  <b className="font-mono text-slate-900 tabular-nums shrink-0">{tzs(wo.totalCost)}</b>
                </div>
              </div>
            ))}
            {boatMaint.length === 0 && (
              <div className="text-center text-slate-400 py-6 text-xs">{t('Hakuna matengenezo.', 'No maintenance orders.')}</div>
            )}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={boatMaint}
              getRowId={r => r.id}
              filterTitle={t('Oda za Matengenezo', 'Vessel Work Orders')}
              filterSubtitle={t('Chuja matengenezo kwa namba, fundi au hali', 'Search work orders by WO #, task title, or status')}
              searchPlaceholder={t('Tafuta kazi au fundi...', 'Search WO #, title, or mechanic...')}
              searchAccessor={wo => `${wo.no} ${wo.title} ${wo.mechanic || ''}`}
              filters={[
                {
                  key: 'status',
                  label: t('Hali', 'Status'),
                  allLabel: t('Hali Zote', 'All Status'),
                  accessor: wo => wo.status,
                },
              ]}
              dateAccessor={wo => wo.date}
              dateLabel={t('Tarehe', 'Date')}
              compact
              emptyText={t('Hakuna matengenezo.', 'No maintenance orders.')}
              columns={[
                {
                  id: 'no',
                  header: t('Namba', 'WO #'),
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
                  cell: ({ row }) => <b className="text-slate-900">{row.original.title}</b>,
                },
                {
                  id: 'mechanic',
                  header: t('Fundi', 'Mechanic'),
                  accessorKey: 'mechanic',
                },
                {
                  id: 'totalCost',
                  header: t('Gharama', 'Total Cost'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'totalCost',
                  cell: ({ row }) => <span className="font-mono font-bold tabular-nums">{tzs(row.original.totalCost)}</span>,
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
      )}

      {profileTab === 'location' && (
        <div className="space-y-4">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3>{t('Historia ya GPS & Matukio ya Usalama', 'GPS Position History & Safety Incidents')}</h3>
                <p>{t('Ripoti za GPS za zamani hazifutwi — kila nukta ina muda wa kunaswa na chanzo.', 'Historical GPS points are immutable with capture timestamp, accuracy and sync state.')}</p>
              </div>
              <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
                <button type="button" onClick={handleCapturePing} disabled={pingingGps} className="btn-secondary justify-center min-h-[40px] text-xs">
                  <Navigation size={14} /> {pingingGps ? t('Inanasa...', 'Capturing...') : t('Nasa GPS Ping', 'Capture GPS Ping')}
                </button>
                <button type="button" onClick={() => setIncidentModal(true)} className="btn-accent justify-center min-h-[40px] text-xs">
                  <ShieldAlert size={14} /> {t('Ripoti Tukio', 'Report Incident')}
                </button>
              </div>
            </div>

            {allBoatIncidents.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 m-0">
                  {t('Matukio ya Usalama Kwenye Boti Hii', 'Vessel Safety Incidents')}
                </h4>
                {allBoatIncidents.map(inc => (
                  <div key={inc.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <b className="font-mono text-slate-900">{inc.ref}</b>
                        <Badge variant={inc.status === 'Closed' ? 'green' : inc.severity === 'Critical' ? 'red' : 'amber'}>
                          {inc.status}
                        </Badge>
                        <span className="text-slate-500">{inc.syncState}</span>
                      </div>
                      <p className="text-slate-700 m-0">{inc.description}</p>
                    </div>
                    {inc.status !== 'Closed' && (
                      <button type="button" onClick={() => setDispatchIncident(inc)} className="btn-primary w-full sm:w-auto justify-center min-h-[40px] text-xs py-1.5 px-3 shrink-0">
                        {t('Shughulikia / Msaada', 'Coordinate Aid')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Mobile GPS History Cards */}
            <div className="md:hidden space-y-2">
              {locHistory.map(l => (
                <div key={`mob-loc-${l.id}`} className="mobile-card flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <b className="text-slate-900 block leading-snug break-words">{l.areaName || 'Lake Sector'}</b>
                    <span className="font-mono text-[11px] text-slate-600 block tabular-nums">
                      {l.lat.toFixed(4)}, {l.lng.toFixed(4)} · ±{l.accuracyM}m
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 block">
                      {fmtT(l.capturedAt)} · {l.source}
                    </span>
                  </div>
                  <Badge variant={l.syncState === 'Delivered' ? 'green' : 'amber'}>{l.syncState}</Badge>
                </div>
              ))}
              {locHistory.length === 0 && (
                <div className="text-center text-slate-400 py-6 text-xs">{t('Hakuna historia ya GPS.', 'No GPS reports yet.')}</div>
              )}
            </div>

            <div className="hidden md:block">
              <DataTable
                data={locHistory}
                getRowId={r => r.id}
                filterTitle={t('Historia ya GPS', 'GPS Position Log')}
                filterSubtitle={t('Kumbukumbu za eneo zilizothibitishwa', 'Immutable GPS pings with accuracy and sync state')}
                searchPlaceholder={t('Tafuta eneo au chanzo cha GPS...', 'Search sector or GPS source...')}
                searchAccessor={l => `${l.areaName || ''} ${l.source || ''} ${l.syncState || ''}`}
                filters={[
                  {
                    key: 'syncState',
                    label: t('Mawasiliano', 'Sync'),
                    allLabel: t('Hali Zote', 'All Sync States'),
                    accessor: l => l.syncState,
                  },
                ]}
                dateAccessor={l => l.capturedAt}
                dateLabel={t('Muda', 'Captured')}
                compact
                emptyText={t('Hakuna historia ya GPS.', 'No GPS reports yet.')}
                columns={[
                  {
                    id: 'capturedAt',
                    header: t('Muda wa Kunaswa', 'Captured Time'),
                    accessorKey: 'capturedAt',
                    cell: ({ row }) => <span className="font-mono text-xs text-slate-700">{fmtT(row.original.capturedAt)}</span>,
                  },
                  {
                    id: 'areaName',
                    header: t('Eneo / Sekta', 'Sector / Area'),
                    accessorFn: l => l.areaName || '—',
                  },
                  {
                    id: 'coords',
                    header: t('Koordinati', 'Lat / Lng'),
                    accessorFn: l => `${l.lat.toFixed(4)}, ${l.lng.toFixed(4)}`,
                    cell: ({ getValue }) => <span className="font-mono text-xs tabular-nums text-slate-800">{getValue()}</span>,
                  },
                  {
                    id: 'accuracy',
                    header: t('Usahihi & Chanzo', 'Accuracy & Source'),
                    accessorFn: l => `±${l.accuracyM}m · ${l.source}`,
                    cell: ({ getValue }) => <span className="text-xs text-slate-600">{getValue()}</span>,
                  },
                  {
                    id: 'syncState',
                    header: t('Mawasiliano', 'Sync State'),
                    accessorKey: 'syncState',
                    cell: ({ row }) => <Badge variant={row.original.syncState === 'Delivered' ? 'green' : 'amber'}>{row.original.syncState}</Badge>,
                  },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {profileTab === 'fish' && (
        <div className="panel">
          <div className="panel-header">
            <h3>{t('Samaki & Mizigo Kutoka Kwenye Boti Hii', 'Fish Catch & Deliveries')}</h3>
          </div>

          {/* Mobile Fish Catch Cards */}
          <div className="md:hidden space-y-2.5">
            {boatBatches.map(b => (
              <div key={`mob-fish-${b.id}`} className="mobile-card flex flex-col gap-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <b className="font-mono text-sm text-[#052d56] block">{b.no}</b>
                    <span className="text-slate-700 font-semibold block leading-snug break-words">{spLabel(b.sp)} ({gradeLabel(b.grade)})</span>
                    <span className="font-mono text-[10.5px] text-slate-400">{b.date}</span>
                  </div>
                  <Badge variant={b.st === 'accepted' ? 'green' : 'amber'}>{b.st}</Badge>
                </div>
                <div className="flex items-center justify-between bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                  <div>
                    <span className="text-[10px] text-slate-500 block">{t('Uzito', 'Weight')}</span>
                    <b className="font-mono text-slate-900 tabular-nums">{f(b.kg)} kg</b>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 block">{t('Thamani', 'Gross Value')}</span>
                    <b className="font-mono text-emerald-700 tabular-nums">{tzs(tot(b))}</b>
                  </div>
                </div>
              </div>
            ))}
            {boatBatches.length === 0 && (
              <div className="text-center text-slate-400 py-6 text-xs">{t('Hakuna mizigo ya samaki bado.', 'No fish deliveries recorded.')}</div>
            )}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={boatBatches}
              getRowId={r => r.id}
              filterTitle={t('Samaki Kutoka Kwenye Boti', 'Vessel Catch & Deliveries')}
              filterSubtitle={t('Chuja mizigo ya samaki kwa namba, aina au ubora', 'Filter catch batches by batch #, species, or QC status')}
              searchPlaceholder={t('Tafuta mzigo au aina ya samaki...', 'Search batch # or fish species...')}
              searchAccessor={b => `${b.no} ${spLabel(b.sp)} ${gradeLabel(b.grade)} ${b.st}`}
              filters={[
                {
                  key: 'st',
                  label: t('Hali', 'QC Status'),
                  allLabel: t('Hali Zote', 'All QC Status'),
                  accessor: b => b.st,
                },
              ]}
              dateAccessor={b => b.date}
              dateLabel={t('Tarehe', 'Date')}
              compact
              emptyText={t('Hakuna mizigo ya samaki bado.', 'No fish deliveries recorded.')}
              columns={[
                {
                  id: 'no',
                  header: t('Mzigo #', 'Batch'),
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
                  id: 'species',
                  header: t('Aina', 'Species'),
                  accessorFn: b => `${spLabel(b.sp)} (${gradeLabel(b.grade)})`,
                },
                {
                  id: 'kg',
                  header: t('Uzito (kg)', 'Weight'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'kg',
                  cell: ({ row }) => <span className="font-mono font-bold tabular-nums">{f(row.original.kg)} kg</span>,
                },
                {
                  id: 'value',
                  header: t('Thamani', 'Gross Value'),
                  meta: { align: 'right', nowrap: true },
                  accessorFn: b => tot(b),
                  cell: ({ getValue }) => <span className="font-mono font-semibold tabular-nums">{tzs(getValue())}</span>,
                },
                {
                  id: 'st',
                  header: t('Hali ya Ubora', 'QC Status'),
                  accessorKey: 'st',
                  cell: ({ row }) => <Badge variant={row.original.st === 'accepted' ? 'green' : 'amber'}>{row.original.st}</Badge>,
                },
              ]}
            />
          </div>
        </div>
      )}

      {profileTab === 'accounts' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>{t('Akaunti za Wavuvi Kwenye Boti Hii', 'Individual Fisherman Accounts on This Vessel')}</h3>
              <p>{t('Bonyeza kadi yoyote kufungua taarifa kamili ya mvuvi: samaki, mafuta, kibalua, na malipo.', 'Click any card to open the fisherman’s full statement, catch deliveries, fuel debt, kibalua & payouts.')}</p>
            </div>
            <button
              type="button"
              onClick={() => go('crew')}
              className="btn-secondary text-xs shrink-0"
            >
              <Anchor size={14} /> {t('Daftari la Wavuvi', 'Crew Directory')}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {boatMemberAccounts.map(({ key, target, roleLabel, statusLabel, resolved }) => {
              const stmt = resolved.directStatement
              const fuelDebt = stmt?.fuelDebt || 0
              const fishOwed = stmt?.fishOwed || 0
              return (
                <div
                  key={key}
                  onClick={() => setAccountTarget(target)}
                  className="p-3.5 sm:p-4 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/40 hover:border-blue-300 cursor-pointer space-y-2.5 text-xs transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <b className="text-sm text-slate-900 leading-snug break-words">{resolved.personName}</b>
                        <Badge variant={statusLabel === 'Active' ? 'green' : 'neutral'}>{statusLabel}</Badge>
                      </div>
                      <span className="text-[11px] text-blue-700 font-medium block mt-0.5 leading-snug break-words">{roleLabel}</span>
                      <span className="text-slate-500 font-mono text-[11px] block break-words">
                        {resolved.directSup?.no ? `${resolved.directSup.no} · ` : ''}{resolved.personPhone || '—'}
                      </span>
                    </div>
                    <Badge variant={resolved.netPersonalBalance >= 0 ? 'green' : 'amber'}>
                      {resolved.netPersonalBalance >= 0 ? t('Anadai / Safi', 'Net Payable') : t('Anadaiwa', 'Net Debt')}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-2 border-t border-slate-200/70">
                    <div className="min-w-0">
                      <span className="text-[10px] sm:text-xs text-slate-500 block leading-tight break-words">{t('Samaki / Kibalua', 'Fish / Kibalua')}</span>
                      <b className="font-mono text-[11px] sm:text-xs text-slate-900 tabular-nums block break-words">
                        {tzs(fishOwed + resolved.activeKibaluaDue)}
                      </b>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] sm:text-xs text-slate-500 block leading-tight break-words">{t('Deni la Mafuta', 'Fuel Debt')}</span>
                      <b className="font-mono text-[11px] sm:text-xs text-amber-700 tabular-nums block break-words">{tzs(fuelDebt)}</b>
                    </div>
                    <div className="min-w-0 text-right sm:text-left">
                      <span className="text-[10px] sm:text-xs text-slate-500 block leading-tight break-words">{t('Salio Halisi', 'Net Balance')}</span>
                      <b className={`font-mono text-[11px] sm:text-xs tabular-nums block break-words ${resolved.netPersonalBalance < 0 ? 'text-rose-600' : 'text-[#052d56]'}`}>
                        {tzs(resolved.netPersonalBalance)}
                      </b>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">
                      {resolved.isSharedBoatLedger && resolved.fallbackSup
                        ? t(`Akaunti ya chombo: ${resolved.fallbackSup.name}`, `Vessel ledger: ${resolved.fallbackSup.name}`)
                        : t('Akaunti binafsi ya mvuvi', 'Direct personal ledger')}
                    </span>
                    <span className="inline-flex items-center gap-1 text-blue-700 font-bold text-[11px]">
                      {t('Fungua Akaunti Kamili', 'Open Full Account')} <ChevronRight size={13} />
                    </span>
                  </div>
                </div>
              )
            })}
            {boatMemberAccounts.length === 0 && (
              <div className="col-span-full text-center py-8 text-slate-400">
                {t('Hakuna mvuvi aliyepangiwa boti hii bado.', 'No fishermen linked to this vessel yet.')}
              </div>
            )}
          </div>
        </div>
      )}

      {profileTab === 'history' && (
        <div className="panel">
          <div className="panel-header">
            <h3>{t('Historia Kamili ya Boti', 'Unified Chronological Vessel History')}</h3>
          </div>
          <div className="space-y-2">
            {unifiedHistory.map(ev => (
              <div key={ev.id} className="flex items-start gap-3 p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 text-xs">
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 shrink-0 mt-0.5">
                  {ev.kind}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b className="text-slate-900">{ev.title}</b>
                    <span className="font-mono text-[11px] text-slate-500">{fmtT(ev.at)}</span>
                  </div>
                  <p className="text-slate-600 m-0 mt-0.5">{ev.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Shared Authoritative Modals Pre-Bound to This Boat */}
      <FuelIssueModal
        open={fuelModal}
        onClose={() => setFuelModal(false)}
        defaultBoatId={boat.id}
        defaultTripId={activeTrip?.id || ''}
        defaultSupId={boat.captainId || boat.ownerId || ''}
      />
      <CrewAssignModal
        open={crewModal}
        onClose={() => setCrewModal(false)}
        defaultBoatId={boat.id}
      />
      <TripFormModal
        open={tripModal}
        onClose={() => { setTripModal(false); setTripToClose(null) }}
        defaultBoatId={boat.id}
        activeTrip={tripToClose}
      />
      <SafetyIncidentModal
        open={incidentModal}
        onClose={() => setIncidentModal(false)}
        defaultBoatId={boat.id}
      />
      <WorkOrderModal
        open={workOrderModal}
        onClose={() => setWorkOrderModal(false)}
        defaultBoatId={boat.id}
      />
      <AssistanceDispatchModal
        open={Boolean(dispatchIncident)}
        onClose={() => setDispatchIncident(null)}
        incident={dispatchIncident}
      />
      <FishermanAccountModal
        accountTarget={accountTarget}
        onClose={() => setAccountTarget(null)}
        onOpenBoat={(bId, subTab) => openBoat(bId, subTab || 'overview')}
      />
    </div>
  )
}
