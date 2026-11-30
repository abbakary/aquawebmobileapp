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
  Search
} from 'lucide-react'
import {
  useS,
  SITES,
  getLatestBoatLocation,
  getBoatLocationHistory,
  getLocationFreshness,
  getActiveBoatTrip,
  getOpenBoatIncidents,
  supAccountStatement,
  tot
} from '../store'
import { Badge, Modal, Field, f, tzs, fmtT } from '../ui'
import FleetMap from '../components/FleetMap'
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
  const { s, a, t, spLabel } = useS()
  const boats = s?.boats || []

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

  const [newBoatForm, setNewBoatForm] = useState({
    code: 'MT-012',
    name: 'MV Mwanza Star',
    regNo: 'TZ-MWZ-012',
    captain: '',
    captainPhone: '+255 754 ',
    landingSite: SITES[0],
    engine: 'Yamaha 40HP Enduro',
    boatType: 'FRP Insulated Catch Vessel (10m)',
    ownerType: 'Company-managed',
  })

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
  const boatTrips = (s?.boatTrips || []).filter(tr => tr.boatId === boat?.id)
  const boatFuel = (s?.fuelIssues || []).filter(fi => fi.boatId === boat?.id)
  const boatMaint = (s?.maintenanceOrders || []).filter(wo => wo.boatId === boat?.id)
  const boatBatches = (s?.batches || []).filter(bt => bt.boatId === boat?.id || bt.sup === boat?.ownerId)
  const boatSeason = (s?.seasons || []).find(se => se.id === (boat?.seasonId || s?.activeSeasonId))

  // Linked unique fisherman accounts on this boat
  const linkedSupIds = Array.from(new Set([
    boat?.ownerId,
    boat?.captainId,
    ...crewAll.map(c => c.supId),
  ].filter(Boolean)))
  const linkedAccounts = linkedSupIds
    .map(id => {
      const sup = (s?.suppliers || []).find(x => x.id === id)
      if (!sup) return null
      return { sup, stmt: supAccountStatement(s, sup.id) }
    })
    .filter(Boolean)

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
      areaName: latestLoc?.areaName || boat.landingSite,
      note: 'Manual GPS ping from Boat Profile',
    })
    setPingingGps(false)
  }

  const handleRegisterBoat = async () => {
    if (!newBoatForm.name.trim()) return
    await a.addBoat({
      ...newBoatForm,
      status: 'Operational',
      fuelTankCapacityL: 120,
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
                  <span className="text-[11px] font-medium text-slate-500 truncate">{b.regNo}</span>
                  {isSelectedOnMap && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-[#052d56]">
                      {t('Kwenye Ramani', 'On Map')}
                    </span>
                  )}
                </div>
                <h3 className="text-[15px] font-extrabold text-slate-900 mt-1 mb-0 truncate">{b.name}</h3>
                <p className="text-xs text-slate-500 m-0 truncate">
                  {b.captain} · {b.landingSite}
                </p>
              </div>
              {statusBadge(b.status)}
            </div>

            {incs.length > 0 && (
              <div className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-2">
                <span className="font-bold truncate">
                  {incs[0].ref} · {incs[0].type.replace('_', ' ')}
                </span>
                <span className="text-[11px] font-semibold shrink-0">{incs[0].status}</span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 text-xs pt-0.5">
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-500 block">{t('Wahudumu', 'Crew')}</span>
                <b className="font-mono text-slate-900 tabular-nums">{cCount || 1}</b>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-500 block">{t('Mafuta', 'Fuel')}</span>
                <b className={`font-mono tabular-nums ${fuelPct < 25 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {b.estimatedFuelL ?? 0}L
                </b>
                <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden mt-1">
                  <div className={`h-full rounded-full ${fuelPct < 25 ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${fuelPct}%` }} />
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-500 block">{t('GPS', 'Position')}</span>
                <b className={`text-[11px] block truncate ${
                  fr.state === 'live' ? 'text-emerald-700' : fr.state === 'stale' ? 'text-amber-700' : 'text-slate-600'
                }`}>
                  {t(fr.labelSw, fr.labelEn)}
                </b>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500 truncate">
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
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-slate-200/80 p-0.5 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFleetDisplay('map')}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition ${fleetDisplay === 'map' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
              >
                <MapIcon size={13} /> {t('Ramani', 'Live Map')}
              </button>
              <button
                type="button"
                onClick={() => setFleetDisplay('list')}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition ${fleetDisplay === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
              >
                <List size={13} /> {t('Orodha', 'Fleet List')}
              </button>
            </div>
            <button type="button" onClick={() => setNewBoatModal(true)} className="btn-primary text-xs">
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
          <Modal title={t('Sajili Boti Mpya', 'Register New Boat')} onClose={() => setNewBoatModal(false)} maxWidth="max-w-md">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('Kodi ya Boti (mf. MT-012)', 'Boat Code')}>
                  <input type="text" value={newBoatForm.code} onChange={e => setNewBoatForm(f => ({ ...f, code: e.target.value }))} className="input-field font-mono" />
                </Field>
                <Field label={t('Usajili', 'Registration No.')}>
                  <input type="text" value={newBoatForm.regNo} onChange={e => setNewBoatForm(f => ({ ...f, regNo: e.target.value }))} className="input-field font-mono" />
                </Field>
              </div>
              <Field label={t('Jina la Boti', 'Boat Name')}>
                <input type="text" value={newBoatForm.name} onChange={e => setNewBoatForm(f => ({ ...f, name: e.target.value }))} className="input-field" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('Nahodha', 'Captain')}>
                  <input type="text" value={newBoatForm.captain} onChange={e => setNewBoatForm(f => ({ ...f, captain: e.target.value }))} className="input-field" />
                </Field>
                <Field label={t('Mwalo', 'Landing Site')}>
                  <select value={newBoatForm.landingSite} onChange={e => setNewBoatForm(f => ({ ...f, landingSite: e.target.value }))} className="input-field">
                    {SITES.map(st => <option key={st} value={st}>{st}</option>)}
                  </select>
                </Field>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setNewBoatModal(false)} className="btn-secondary">{t('Ghairi', 'Cancel')}</button>
                <button type="button" onClick={handleRegisterBoat} className="btn-primary">{t('Sajili Boti', 'Save Boat')}</button>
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setViewMode('fleet')}
          className="btn-secondary text-xs py-1.5 px-3"
        >
          <ChevronLeft size={15} />
          {t('Rudi Kwenye Orodha ya Boti', 'All Fleet & Live Map')}
        </button>

        <div className="flex items-center gap-2">
          <select
            value={boat.id}
            onChange={e => openBoat(e.target.value, profileTab)}
            className="input-field py-1.5 text-xs font-bold w-auto"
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
            className="btn-secondary text-xs py-1.5 px-3"
          >
            <Smartphone size={14} />
            <span className="hidden sm:inline">{t('Skrini ya Nahodha', 'Captain Mobile')}</span>
          </button>
        </div>
      </div>

      {/* Unified Boat Header Card (Section 3 Required Summary) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-extrabold px-2.5 py-1 rounded-lg bg-[#052d56] text-white">
                {boat.code || boat.regNo}
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 m-0">{boat.name}</h2>
              {statusBadge(boat.status)}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <span>{t('Usajili:', 'Reg:')} <b className="font-mono text-slate-800">{boat.regNo}</b></span>
              <span aria-hidden="true">·</span>
              <span>{boat.ownerType}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1"><MapPin size={12} className="text-blue-700" /> {boat.landingSite}</span>
              {boatSeason && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{boatSeason.name}</span>
                </>
              )}
            </div>
          </div>

          {/* Primary Actions on Boat */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => { setTripToClose(activeTrip); setTripModal(true) }}
              className="btn-secondary text-xs"
            >
              {activeTrip ? <Flag size={14} className="text-emerald-600" /> : <Play size={14} className="text-blue-700" />}
              {activeTrip ? t('Maliza Safari', 'End Trip') : t('Anzisha Safari', 'Start Trip')}
            </button>
            <button type="button" onClick={() => setFuelModal(true)} className="btn-primary text-xs">
              <FuelIcon size={14} /> {t('Toa Mafuta', 'Issue Fuel')}
            </button>
            <button type="button" onClick={() => setIncidentModal(true)} className="btn-accent text-xs">
              <ShieldAlert size={14} /> {t('Ripoti Tukio', 'Report Incident')}
            </button>
          </div>
        </div>

        {/* Key Metrics Strip (Captain, Trip, GPS Age, Fuel, Alerts) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[10.5px] text-slate-500 block">{t('Nahodha & Wahudumu', 'Captain & Crew')}</span>
            <b className="text-slate-900 block truncate mt-0.5">{boat.captain}</b>
            <span className="text-[11px] text-slate-500 tabular-nums">{activeCrew.length || 1} {t('wahudumu hai', 'active crew')}</span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[10.5px] text-slate-500 block">{t('Safari ya Sasa', 'Current Trip')}</span>
            <b className="font-mono text-slate-900 block truncate mt-0.5">{activeTrip ? activeTrip.tripNo : t('Hakuna', 'Docked')}</b>
            <span className="text-[11px] text-slate-500 truncate block">{activeTrip ? activeTrip.targetArea : t('Tayari kwa safari', 'Ready at pier')}</span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[10.5px] text-slate-500 block">{t('GPS ya Mwisho', 'Last GPS & Age')}</span>
            <b className={`block truncate mt-0.5 ${
              freshness.state === 'live' ? 'text-emerald-700' : freshness.state === 'stale' ? 'text-amber-700' : 'text-slate-800'
            }`}>
              {t(freshness.labelSw, freshness.labelEn)}
            </b>
            <span className="font-mono text-[10.5px] text-slate-500 block truncate tabular-nums">
              {latestLoc ? `${latestLoc.lat.toFixed(3)}, ${latestLoc.lng.toFixed(3)} · ±${latestLoc.accuracyM}m` : '—'}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[10.5px] text-slate-500 block">{t('Hali ya Mafuta', 'Fuel Status')}</span>
            <b className={`font-mono block mt-0.5 tabular-nums ${fuelPct < 25 ? 'text-rose-600' : 'text-slate-900'}`}>
              {boat.estimatedFuelL ?? 0}L / {boat.fuelTankCapacityL || 120}L ({fuelPct}%)
            </b>
            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-1">
              <div className={`h-full rounded-full ${fuelPct < 25 ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${fuelPct}%` }} />
            </div>
          </div>

          <div className={`p-2.5 rounded-xl border col-span-2 sm:col-span-1 ${openIncidents.length > 0 ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200/70'}`}>
            <span className="text-[10.5px] text-slate-500 block">{t('Tahadhari za Usalama', 'Safety Alerts')}</span>
            <b className={`block mt-0.5 ${openIncidents.length > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
              {openIncidents.length > 0 ? `${openIncidents.length} ${t('Wazi', 'Open Alert')}` : t('Salama (0)', 'All Clear')}
            </b>
            {openIncidents.length > 0 ? (
              <button
                type="button"
                onClick={() => setDispatchIncident(openIncidents[0])}
                className="text-[11px] font-bold text-rose-800 underline mt-0.5"
              >
                {openIncidents[0].ref} · {t('Tuma Msaada', 'Dispatch')}
              </button>
            ) : (
              <span className="text-[11px] text-slate-500">{t('Hakuna dharura', 'Nominal')}</span>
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
                    <div className="flex flex-wrap gap-2 pt-1">
                      {inc.status === 'Reported' && (
                        <button type="button" onClick={() => a.acknowledgeIncident(inc.id)} className="btn-secondary text-xs py-1.5 px-3">
                          {t('Kubali Taarifa', 'Acknowledge')}
                        </button>
                      )}
                      <button type="button" onClick={() => setDispatchIncident(inc)} className="btn-primary text-xs py-1.5 px-3">
                        {t('Tuma Boti ya Msaada', 'Dispatch Assistance')}
                      </button>
                      <button type="button" onClick={() => go('safety')} className="btn-secondary text-xs py-1.5 px-3">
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
            <div className="flex flex-wrap gap-2 pt-1">
              <a href={`tel:${(boat.captainPhone || '').replace(/\s+/g, '')}`} className="btn-secondary text-xs no-underline">
                <Phone size={13} /> {t('Piga Nahodha', 'Call Captain')}
              </a>
              <button type="button" onClick={handleCapturePing} disabled={pingingGps} className="btn-secondary text-xs">
                <Navigation size={13} /> {pingingGps ? t('Inanasa...', 'Capturing...') : t('Nasa GPS Sasa', 'Ping GPS Now')}
              </button>
            </div>
          </div>
        </div>
      )}

      {profileTab === 'crew' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>{t('Wahudumu Waliopangwa & Historia Yao', 'Assigned Crew & Assignment History')}</h3>
              <p>{t('Kubadilisha mhudumu huhifadhi rekodi ya zamani na akaunti binafsi ya kila mvuvi.', 'Reassigning crew preserves historical records and individual fisherman accounts.')}</p>
            </div>
            <button type="button" onClick={() => setCrewModal(true)} className="btn-primary text-xs">
              <Plus size={14} /> {t('Panga Mhudumu', 'Assign Crew')}
            </button>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('Jina la Mvuvi', 'Fisherman')}</th>
                  <th>{t('Cheo', 'Position')}</th>
                  <th>{t('Aina', 'Type')}</th>
                  <th>{t('Simu', 'Phone')}</th>
                  <th>{t('Tarehe', 'Period')}</th>
                  <th>{t('Hali', 'Status')}</th>
                </tr>
              </thead>
              <tbody>
                {crewAll.map(c => (
                  <tr key={c.id}>
                    <td><b>{c.fishermanName}</b></td>
                    <td>{c.position}</td>
                    <td>{c.accountType}</td>
                    <td className="font-mono text-xs">{c.phone || '—'}</td>
                    <td className="font-mono text-xs">{c.startDate} {c.endDate ? `→ ${c.endDate}` : '→ Present'}</td>
                    <td><Badge variant={c.status === 'Active' ? 'green' : 'neutral'}>{c.status}</Badge></td>
                  </tr>
                ))}
                {crewAll.length === 0 && (
                  <tr><td colSpan="6" className="text-center text-slate-400 py-6">{t('Hakuna wahudumu bado.', 'No crew assignments yet.')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {pastCrew.length > 0 && (
            <p className="text-xs text-slate-500 m-0">
              {t(`Historia ya wahudumu waliopita (${pastCrew.length}) imehifadhiwa.`, `${pastCrew.length} historical crew assignment(s) preserved.`)}
            </p>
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
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('Namba', 'Trip No')}</th>
                  <th>{t('Eneo Lengwa', 'Target Sector')}</th>
                  <th>{t('Kuondoka', 'Departed')}</th>
                  <th className="num">{t('Wahudumu', 'Crew')}</th>
                  <th className="num">{t('Mafuta', 'Fuel')}</th>
                  <th className="num">{t('Samaki (kg)', 'Catch (kg)')}</th>
                  <th>{t('Hali', 'Status')}</th>
                </tr>
              </thead>
              <tbody>
                {boatTrips.map(tr => (
                  <tr key={tr.id}>
                    <td className="font-mono font-bold">{tr.tripNo}</td>
                    <td>{tr.targetArea}</td>
                    <td className="font-mono text-xs">{fmtT(tr.departedAt)}</td>
                    <td className="num">{tr.crewCount}</td>
                    <td className="num">{tr.fuelIssuedL} L</td>
                    <td className="num">{f(tr.estimatedCatchKg)}</td>
                    <td>
                      <Badge variant={tr.status === 'Active' ? 'blue' : tr.status === 'Overdue' ? 'red' : 'green'}>
                        {tr.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
                {boatTrips.length === 0 && (
                  <tr><td colSpan="7" className="text-center text-slate-400 py-6">{t('Hakuna safari zilizorekodiwa.', 'No trips recorded yet.')}</td></tr>
                )}
              </tbody>
            </table>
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
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('Namba', 'Ref')}</th>
                  <th>{t('Tarehe', 'Date')}</th>
                  <th>{t('Aina', 'Fuel')}</th>
                  <th className="num">{t('Lita', 'Litres')}</th>
                  <th className="num">{t('Jumla', 'Total')}</th>
                  <th>{t('Utaratibu', 'Arrangement')}</th>
                  <th>{t('Kiungo', 'Link')}</th>
                </tr>
              </thead>
              <tbody>
                {boatFuel.map(fi => (
                  <tr key={fi.id}>
                    <td className="font-mono font-bold">{fi.no}</td>
                    <td className="font-mono text-xs">{fi.date}</td>
                    <td>{fi.fuel}</td>
                    <td className="num font-bold">{f(fi.litres)} L</td>
                    <td className="num">{tzs(fi.total)}</td>
                    <td className="text-xs">{fi.arrangement}</td>
                    <td className="text-xs font-mono">{fi.incidentId ? 'Incident' : fi.tripId ? 'Trip' : 'Standard'}</td>
                  </tr>
                ))}
                {boatFuel.length === 0 && (
                  <tr><td colSpan="7" className="text-center text-slate-400 py-6">{t('Hakuna mafuta yaliyotolewa bado.', 'No fuel issued yet.')}</td></tr>
                )}
              </tbody>
            </table>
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
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('Namba', 'WO #')}</th>
                  <th>{t('Tarehe', 'Date')}</th>
                  <th>{t('Kazi', 'Title')}</th>
                  <th>{t('Fundi', 'Mechanic')}</th>
                  <th className="num">{t('Gharama', 'Total Cost')}</th>
                  <th>{t('Hali', 'Status')}</th>
                </tr>
              </thead>
              <tbody>
                {boatMaint.map(wo => (
                  <tr key={wo.id}>
                    <td className="font-mono font-bold">{wo.no}</td>
                    <td className="font-mono text-xs">{wo.date}</td>
                    <td><b>{wo.title}</b></td>
                    <td className="text-xs">{wo.mechanic}</td>
                    <td className="num">{tzs(wo.totalCost)}</td>
                    <td><Badge variant={wo.status === 'Completed' ? 'green' : 'amber'}>{wo.status}</Badge></td>
                  </tr>
                ))}
                {boatMaint.length === 0 && (
                  <tr><td colSpan="6" className="text-center text-slate-400 py-6">{t('Hakuna matengenezo.', 'No maintenance orders.')}</td></tr>
                )}
              </tbody>
            </table>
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
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleCapturePing} disabled={pingingGps} className="btn-secondary text-xs">
                  <Navigation size={14} /> {pingingGps ? t('Inanasa...', 'Capturing...') : t('Nasa GPS Ping', 'Capture GPS Ping')}
                </button>
                <button type="button" onClick={() => setIncidentModal(true)} className="btn-accent text-xs">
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
                      <div className="flex items-center gap-2">
                        <b className="font-mono text-slate-900">{inc.ref}</b>
                        <Badge variant={inc.status === 'Closed' ? 'green' : inc.severity === 'Critical' ? 'red' : 'amber'}>
                          {inc.status}
                        </Badge>
                        <span className="text-slate-500">{inc.syncState}</span>
                      </div>
                      <p className="text-slate-700 m-0">{inc.description}</p>
                    </div>
                    {inc.status !== 'Closed' && (
                      <button type="button" onClick={() => setDispatchIncident(inc)} className="btn-primary text-xs py-1.5 px-3 shrink-0">
                        {t('Shughulikia / Msaada', 'Coordinate Aid')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t('Muda wa Kunaswa', 'Captured Time')}</th>
                    <th>{t('Eneo / Sekta', 'Sector / Area')}</th>
                    <th>{t('Koordinati', 'Lat / Lng')}</th>
                    <th>{t('Usahihi & Chanzo', 'Accuracy & Source')}</th>
                    <th>{t('Mawasiliano', 'Sync State')}</th>
                  </tr>
                </thead>
                <tbody>
                  {locHistory.map(l => (
                    <tr key={l.id}>
                      <td className="font-mono text-xs">{fmtT(l.capturedAt)}</td>
                      <td>{l.areaName || '—'}</td>
                      <td className="font-mono text-xs tabular-nums">{l.lat.toFixed(4)}, {l.lng.toFixed(4)}</td>
                      <td className="text-xs">±{l.accuracyM}m · {l.source}</td>
                      <td><Badge variant={l.syncState === 'Delivered' ? 'green' : 'amber'}>{l.syncState}</Badge></td>
                    </tr>
                  ))}
                  {locHistory.length === 0 && (
                    <tr><td colSpan="5" className="text-center text-slate-400 py-6">{t('Hakuna historia ya GPS.', 'No GPS reports yet.')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {profileTab === 'fish' && (
        <div className="panel">
          <div className="panel-header">
            <h3>{t('Samaki & Mizigo Kutoka Kwenye Boti Hii', 'Fish Catch & Deliveries')}</h3>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('Mzigo #', 'Batch')}</th>
                  <th>{t('Tarehe', 'Date')}</th>
                  <th>{t('Aina', 'Species')}</th>
                  <th className="num">{t('Uzito (kg)', 'Weight')}</th>
                  <th className="num">{t('Thamani', 'Gross Value')}</th>
                  <th>{t('Hali ya Ubora', 'QC Status')}</th>
                </tr>
              </thead>
              <tbody>
                {boatBatches.map(b => (
                  <tr key={b.id}>
                    <td className="font-mono font-bold">{b.no}</td>
                    <td className="font-mono text-xs">{b.date}</td>
                    <td>{spLabel(b.sp)} ({b.grade})</td>
                    <td className="num font-bold">{f(b.kg)} kg</td>
                    <td className="num">{tzs(tot(b))}</td>
                    <td><Badge variant={b.st === 'accepted' ? 'green' : 'amber'}>{b.st}</Badge></td>
                  </tr>
                ))}
                {boatBatches.length === 0 && (
                  <tr><td colSpan="6" className="text-center text-slate-400 py-6">{t('Hakuna mizigo ya samaki bado.', 'No fish deliveries recorded.')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {profileTab === 'accounts' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>{t('Akaunti za Wavuvi Waliounganishwa', 'Linked Individual Fisherman Accounts')}</h3>
              <p>{t('Kila mvuvi hubaki na akaunti na salio lake binafsi hata akihamia boti nyingine.', 'Each fisherman retains an independent ledger balance across assignments.')}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {linkedAccounts.map(({ sup, stmt }) => (
              <div key={sup.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <b className="text-sm text-slate-900 block">{sup.name}</b>
                    <span className="text-slate-500">{sup.no} · {sup.phone}</span>
                  </div>
                  <Badge variant={stmt.netBalance >= 0 ? 'green' : 'amber'}>
                    {stmt.netBalance >= 0 ? t('Anadai', 'Net Payable') : t('Anadaiwa', 'Net Debt')}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70">
                  <div>
                    <span className="text-slate-500 block">{t('Salio la Samaki', 'Fish Owed')}</span>
                    <b className="font-mono text-slate-900 tabular-nums">{tzs(stmt.fishOwed)}</b>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{t('Deni la Mafuta', 'Fuel Debt')}</span>
                    <b className="font-mono text-amber-700 tabular-nums">{tzs(stmt.fuelDebt)}</b>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{t('Salio Halisi', 'Net Balance')}</span>
                    <b className="font-mono text-[#052d56] tabular-nums">{tzs(stmt.netBalance)}</b>
                  </div>
                </div>
              </div>
            ))}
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
    </div>
  )
}
