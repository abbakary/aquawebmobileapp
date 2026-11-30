import React, { useState, useEffect, useMemo } from 'react'
import {
  ShieldAlert,
  LifeBuoy,
  Navigation,
  Fuel as FuelIcon,
  Wrench,
  CheckCircle2,
  Clock,
  Phone,
  Ship,
  Radio,
  WifiOff,
  Wifi,
  Volume2,
  VolumeX,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
  Plus,
  MapPin,
  MessageSquare,
  Check,
  ShieldCheck,
  ChevronRight,
  Compass
} from 'lucide-react'
import {
  useS,
  INCIDENT_STEPS,
  getLocationFreshness,
  getLatestBoatLocation,
  getActiveBoatTrip,
  getOpenBoatIncidents,
  isVesselUser,
  canUserAccessModule,
} from '../store'
import { Badge, Modal, Field, f, tzs, fmtT } from '../ui'
import FleetMap from '../components/FleetMap'
import {
  FuelIssueModal,
  SafetyIncidentModal,
  AssistanceDispatchModal,
  WorkOrderModal,
  captureBestGps,
} from '../components/SharedForms'

const INCIDENT_TYPE_LABELS = {
  sos: ['Dharura SOS', 'SOS Emergency'],
  low_fuel: ['Mafuta Yanaisha', 'Low Fuel'],
  breakdown: ['Hitilafu ya Boti/Injini', 'Breakdown'],
  overdue: ['Boti Imechelewa', 'Overdue Vessel'],
  medical: ['Dharura ya Afya', 'Medical Emergency'],
  safe_checkin: ['Tuko Salama', 'Safe Check-in'],
  other: ['Tatizo Jingine', 'Other Incident'],
}

const INCIDENT_BADGE = {
  Critical: 'red',
  High: 'amber',
  Medium: 'blue',
  Info: 'green',
}

function speakSwahili(text, enabled) {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = 'sw-TZ'
    utter.rate = 0.96
    window.speechSynthesis.speak(utter)
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

export default function Safety({ go, mode = 'auto' }) {
  const {
    s, a, t, me, isOnline, pendingSyncCount, syncing, syncNow,
    demoOffline, setDemoOffline, isDemo,
  } = useS()

  const boats = s?.boats || []
  const incidents = s?.safetyIncidents || []
  const assistanceActions = s?.assistanceActions || []
  const fuelIssues = s?.fuelIssues || []
  const workOrders = s?.maintenanceOrders || []
  const locationReports = s?.locationReports || []

  const isVesselAccount = isVesselUser(me)
  const isCaptainRole = isVesselAccount || mode === 'captain'
  const canOpenControlRoom = canUserAccessModule(me, 'safety') && !isVesselAccount
  const [subView, setSubView] = useState(isCaptainRole || !canOpenControlRoom ? 'captain' : 'control')

  useEffect(() => {
    if (mode === 'captain' || !canOpenControlRoom) {
      setSubView('captain')
    }
  }, [mode, canOpenControlRoom])

  // Check subtab handoff
  useEffect(() => {
    try {
      const pending = JSON.parse(sessionStorage.getItem('ft_subtab') || 'null')
      if (pending?.tab === 'safety' && pending.subTab) {
        setSubView(pending.subTab)
        sessionStorage.removeItem('ft_subtab')
      }
    } catch {}
    const onSubTab = e => {
      if (e.detail?.tab === 'safety' && e.detail.subTab) {
        setSubView(e.detail.subTab)
      }
    }
    window.addEventListener('aquacatch:subtab', onSubTab)
    return () => window.removeEventListener('aquacatch:subtab', onSubTab)
  }, [])

  // ── Control Room State ───────────────────────────────────────────────────────
  const [filterStatus, setFilterStatus] = useState('active') // 'active' | 'gps' | 'closed' | 'all'
  const [showMap, setShowMap] = useState(true)
  const [controlBoatId, setControlBoatId] = useState('')
  const [selectedIncidentId, setSelectedIncidentId] = useState(() => {
    const openFirst = incidents.find(i => i.status !== 'Closed' && i.status !== 'Cancelled')
    return openFirst?.id || incidents[0]?.id || ''
  })

  // Shared Modals
  const [reportModal, setReportModal] = useState(false)
  const [reportDefaultType, setReportDefaultType] = useState('low_fuel')
  const [reportDefaultBoat, setReportDefaultBoat] = useState('')
  const [dispatchModalInc, setDispatchModalInc] = useState(null)
  const [fuelModalCtx, setFuelModalCtx] = useState(null)
  const [workOrderCtx, setWorkOrderCtx] = useState(null)
  const [closeModalInc, setCloseModalInc] = useState(null)
  const [closureNotes, setClosureNotes] = useState('')

  // ── Captain Mobile Console State ─────────────────────────────────────────────
  const boundBoatId = isVesselAccount && me?.assignedBoatId && boats.some(b => b.id === me.assignedBoatId)
    ? me.assignedBoatId
    : ''

  const [captainBoatId, setCaptainBoatId] = useState(() => {
    try {
      return boundBoatId || sessionStorage.getItem('ft_captain_boat') || boats.find(b => b.code === 'MT-006')?.id || boats[0]?.id || ''
    } catch {
      return boundBoatId || boats[0]?.id || ''
    }
  })
  const [voiceOn, setVoiceOn] = useState(true)
  const [captainBusy, setCaptainBusy] = useState('')
  const [captainBanner, setCaptainBanner] = useState(null)
  const [sosConfirmOpen, setSosConfirmOpen] = useState(false)
  const [showAllCaptainHistory, setShowAllCaptainHistory] = useState(false)

  useEffect(() => {
    if (boundBoatId) {
      setCaptainBoatId(boundBoatId)
      return
    }
    try {
      const target = sessionStorage.getItem('ft_captain_boat')
      if (target && boats.some(b => b.id === target)) {
        setCaptainBoatId(target)
        sessionStorage.removeItem('ft_captain_boat')
      }
    } catch {}
  }, [boats, boundBoatId])

  const openIncidents = useMemo(
    () => incidents.filter(i => i.status !== 'Closed' && i.status !== 'Cancelled'),
    [incidents]
  )

  const filteredIncidents = useMemo(() => {
    const sorted = incidents.slice().sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime())
    if (filterStatus === 'active') return sorted.filter(i => i.status !== 'Closed' && i.status !== 'Cancelled')
    if (filterStatus === 'closed') return sorted.filter(i => i.status === 'Closed' || i.status === 'Cancelled')
    return sorted
  }, [incidents, filterStatus])

  const liveGpsLocations = useMemo(() => {
    return locationReports
      .slice()
      .sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime())
  }, [locationReports])

  const latestRealGpsPing = useMemo(
    () => liveGpsLocations.find(l => (l.source || '').includes('Live')) || null,
    [liveGpsLocations]
  )

  // Auto-focus Control Room map when a new live GPS ping arrives
  const lastFocusedLiveIdRef = React.useRef('')
  useEffect(() => {
    if (!latestRealGpsPing?.id || latestRealGpsPing.id === lastFocusedLiveIdRef.current) return
    lastFocusedLiveIdRef.current = latestRealGpsPing.id
    if (latestRealGpsPing.boatId) {
      setControlBoatId(latestRealGpsPing.boatId)
    }
  }, [latestRealGpsPing])

  const activeIncident = useMemo(() => {
    return (
      incidents.find(i => i.id === selectedIncidentId) ||
      filteredIncidents[0] ||
      incidents[0] ||
      null
    )
  }, [incidents, filteredIncidents, selectedIncidentId])

  const openBoatProfile = (boatId, tab = 'location') => {
    try {
      sessionStorage.setItem('ft_open_boat', JSON.stringify({ boatId, tab }))
    } catch {}
    window.dispatchEvent(new CustomEvent('aquacatch:open-boat', { detail: { boatId, tab } }))
    if (go) go('fleet')
  }

  // ── Captain One-Tap Actions ──────────────────────────────────────────────────
  const captainBoat = boats.find(b => b.id === (boundBoatId || captainBoatId)) || boats[0]
  const captainTrip = captainBoat ? getActiveBoatTrip(s, captainBoat.id) : null
  const captainLatestLoc = captainBoat ? getLatestBoatLocation(s, captainBoat.id) : null
  const captainFreshness = getLocationFreshness(captainLatestLoc?.capturedAt, captainLatestLoc?.signalQuality)
  const captainOpenIncidents = captainBoat ? getOpenBoatIncidents(s, captainBoat.id) : []
  const captainLatestOpenInc = captainOpenIncidents[0] || null
  const captainRescueDispatch = captainLatestOpenInc
    ? assistanceActions.find(x => x.incidentId === captainLatestOpenInc.id && x.status !== 'Completed') || null
    : null
  const effectivelyOffline = demoOffline || !isOnline

  const handleCaptainSafeCheckIn = async () => {
    if (!captainBoat) return
    setCaptainBusy('safe')
    const gps = await captureBestGps(captainBoat, captainLatestLoc)
    const resolvedArea = gps.isReal && gps.areaName
      ? gps.areaName
      : (captainLatestLoc?.areaName || `${captainBoat.landingSite} Sector`)
    const res = await a.reportSafetyIncident({
      boatId: captainBoat.id,
      type: 'safe_checkin',
      severity: 'Info',
      reporterId: me?.fishermanId || me?.id || '',
      reporterName: me?.name || captainBoat.captain,
      areaName: resolvedArea,
      lat: gps.lat,
      lng: gps.lng,
      accuracyM: gps.accuracyM,
      locationSource: gps.source,
      description: 'Tuko salama — routine vessel safety & GPS check-in',
    })
    setCaptainBusy('')
    const localSaved = Boolean(res?.offlineQueued || effectivelyOffline)
    speakSwahili('Asante. Taarifa ya kuwa mko salama imerekodiwa.', voiceOn)
    setCaptainBanner({
      tone: localSaved ? 'amber' : 'emerald',
      title: localSaved ? t('Imehifadhiwa Kwenye Simu (Offline Queue)', 'Saved Locally — Queued for Auto-Sync') : t('Taarifa Imepokelewa Kituoni!', 'Delivered to Control Room!'),
      detail: `${resolvedArea} · ${gps.lat}, ${gps.lng} (±${gps.accuracyM}m)`,
    })
  }

  const handleCaptainSendLocation = async () => {
    if (!captainBoat) return
    setCaptainBusy('loc')
    const gps = await captureBestGps(captainBoat, captainLatestLoc)
    if (!gps.isReal) {
      setCaptainBusy('')
      speakSwahili('Tafadhali ruhusu GPS kwenye simu au kivinjari ili kutuma eneo halisi.', voiceOn)
      setCaptainBanner({
        tone: 'amber',
        title: gps.denied
          ? t('Ruhusu Location / GPS Kwenye Kivinjari', 'Allow Browser / Device Location Access')
          : t('GPS Halisi Haijapatikana — Washa Location', 'Real GPS Unavailable — Enable Location'),
        detail: gps.denied
          ? t('Bonyeza alama ya kufuli juu kwenye kivinjari kisha ruhusu Location ili meneja aone ulipo.', 'Tap the lock/site icon in your browser bar and allow Location access so shore control sees your real spot.')
          : t('Hakikisha GPS/Location imewashwa kisha bonyeza Tuma Eneo tena.', 'Check that device Location is switched on and tap Send Location again.'),
      })
      return
    }

    const resolvedArea = gps.areaName || `${Number(gps.lat).toFixed(4)}, ${Number(gps.lng).toFixed(4)}`
    const res = await a.reportLocation({
      boatId: captainBoat.id,
      boatCode: captainBoat.code,
      tripId: captainTrip?.id || null,
      reporterId: me?.fishermanId || me?.id || '',
      reporterName: me?.name || captainBoat.captain,
      lat: gps.lat,
      lng: gps.lng,
      accuracyM: gps.accuracyM,
      source: gps.source,
      signalQuality: 'Strong',
      capturedAt: gps.capturedAt,
      areaName: resolvedArea,
      speedKnots: captainBoat.status === 'At Sea' ? 6.4 : 0,
      note: `Live GPS Ping by ${me?.name || captainBoat.captain} (Tuma Eneo)`,
    })
    setCaptainBusy('')
    const localSaved = Boolean(res?.offlineQueued || effectivelyOffline)
    speakSwahili('Eneo lako halisi limetumwa kwa meneja.', voiceOn)
    setCaptainBanner({
      tone: localSaved ? 'amber' : 'blue',
      title: localSaved ? t('Eneo Halisi Limehifadhiwa Kwenye Simu', 'Real Location Saved Locally') : t('Eneo Halisi Limetumwa Kwa Meneja!', 'Live GPS Sent to Control Room!'),
      detail: `${resolvedArea} · ${gps.lat}, ${gps.lng} (±${gps.accuracyM}m)`,
    })
  }

  const handleCaptainEmergencySos = async () => {
    if (!captainBoat) return
    setSosConfirmOpen(false)
    setCaptainBusy('sos')
    const gps = await captureBestGps(captainBoat, captainLatestLoc)
    const resolvedArea = gps.isReal && gps.areaName
      ? gps.areaName
      : (captainLatestLoc?.areaName || `${captainBoat.landingSite} Open Lake`)
    const res = await a.reportSafetyIncident({
      boatId: captainBoat.id,
      type: 'sos',
      severity: 'Critical',
      reporterId: me?.fishermanId || me?.id || '',
      reporterName: me?.name || captainBoat.captain,
      areaName: resolvedArea,
      lat: gps.lat,
      lng: gps.lng,
      accuracyM: gps.accuracyM,
      locationSource: gps.source,
      description: 'DHARURA SOS — Captain triggered immediate vessel emergency alert',
    })
    setCaptainBusy('')
    const localSaved = Boolean(res?.offlineQueued || effectivelyOffline)
    speakSwahili('Tahadhari ya Dharura S O S imetumwa kwa meneja.', voiceOn)
    setCaptainBanner({
      tone: 'rose',
      title: localSaved
        ? t('SOS Imehifadhiwa — Tuma SMS kwa Kituo Mara Moja!', 'SOS Saved Locally — Auto-Syncs on Signal + Use SMS Fallback!')
        : t(`SOS Imefika Kituoni! (${res?.incident?.ref || 'INC'})`, `SOS Alert Received at Control Room!`),
      detail: `${resolvedArea} · ${gps.lat}, ${gps.lng} · ±${gps.accuracyM}m`,
    })
  }

  // Captain's recent events for selected boat (human-readable, no technical clutter)
  const captainHistory = useMemo(() => {
    if (!captainBoat) return []
    const incs = incidents
      .filter(i => i.boatId === captainBoat.id)
      .map(i => ({
        id: i.id,
        kind: 'incident',
        type: i.type,
        title: t(...(INCIDENT_TYPE_LABELS[i.type] || [i.type, i.type])),
        area: i.areaName || captainBoat.landingSite || '',
        at: i.capturedAt,
        syncState: i.syncState || (i.offlinePending ? 'Saved Locally' : 'Delivered'),
        acknowledgedBy: i.acknowledgedBy,
        status: i.status,
      }))
    const locs = locationReports
      .filter(l => l.boatId === captainBoat.id && !(l.note || '').startsWith('Linked to INC-'))
      .map(l => ({
        id: l.id,
        kind: 'gps',
        type: 'gps',
        title: t('Eneo Limetumwa', 'Location Sent'),
        area: l.areaName || captainBoat.landingSite || '',
        at: l.capturedAt,
        syncState: l.syncState || (l.offlinePending ? 'Saved Locally' : 'Delivered'),
        status: l.source,
      }))
    return [...incs, ...locs].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  }, [captainBoat, incidents, locationReports, t])

  // Render active incident helper values
  const incBoat = activeIncident ? boats.find(b => b.id === activeIncident.boatId) : null
  const incTrip = activeIncident?.tripId ? (s?.boatTrips || []).find(tr => tr.id === activeIncident.tripId) : null
  const incLatestLoc = incBoat ? getLatestBoatLocation(s, incBoat.id) : null
  const incFreshness = getLocationFreshness(activeIncident?.capturedAt || incLatestLoc?.capturedAt, incLatestLoc?.signalQuality)
  const incAssistance = activeIncident?.assistanceId
    ? assistanceActions.find(x => x.id === activeIncident.assistanceId)
    : assistanceActions.find(x => x.incidentId === activeIncident?.id)
  const incFuelIssues = activeIncident
    ? fuelIssues.filter(f => f.incidentId === activeIncident.id || (incAssistance && f.assistanceId === incAssistance.id))
    : []
  const incWorkOrders = activeIncident
    ? workOrders.filter(w => w.incidentId === activeIncident.id || (incAssistance && w.assistanceId === incAssistance.id))
    : []
  const incStepIdx = activeIncident ? Math.max(0, INCIDENT_STEPS.indexOf(activeIncident.status)) : 0

  return (
    <div className="page-body animate-fade-slide">
      {/* Header Switcher Bar (shown for Control Room / Managers; hidden on mobile for direct Captain accounts to avoid double header) */}
      {(canOpenControlRoom || subView !== 'captain') && (
        <div className="rounded-2xl p-4 bg-gradient-to-r from-[#042242] via-[#052d56] to-[#0b3a8c] text-white shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-200 block">
                {t('USALAMA WA ZIWA & MSAADA WA HARAKA', 'MARINE SAFETY & ASSISTANCE DISPATCH')}
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-white m-0 mt-0.5">
                {subView === 'captain'
                  ? t('Kituo cha Nahodha & Wahudumu', 'Captain & Crew Safety Portal')
                  : t('Chumba cha Udhibiti wa Usalama na Dharura', 'Safety & Assistance Control Room')}
              </h2>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
              <div className="grid grid-cols-2 sm:inline-flex rounded-xl bg-white/10 p-1 border border-white/15 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setSubView('control')}
                  className={`min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    subView === 'control' ? 'bg-white text-[#042242] shadow-sm' : 'text-sky-100 hover:bg-white/10'
                  }`}
                >
                  <ShieldAlert size={14} className="shrink-0" />
                  <span>{t('Udhibiti', 'Control Room')}</span>
                  {openIncidents.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono tabular-nums shrink-0">
                      {openIncidents.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSubView('captain')}
                  className={`min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    subView === 'captain' ? 'bg-[#18b8b2] text-[#042242] shadow-sm' : 'text-sky-100 hover:bg-white/10'
                  }`}
                >
                  <Compass size={14} className="shrink-0" />
                  <span>{t('Skrini ya Nahodha', 'Captain Mobile')}</span>
                </button>
              </div>

              {subView === 'control' && (
                <button
                  type="button"
                  onClick={() => {
                    setReportDefaultBoat(boats.find(b => b.status === 'At Sea')?.id || boats[0]?.id || '')
                    setReportDefaultType('low_fuel')
                    setReportModal(true)
                  }}
                  className="min-h-[42px] w-full sm:w-auto justify-center px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#042242] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap"
                >
                  <Plus size={15} /> {t('Ripoti Tukio', 'Log Incident')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* VIEW 1: MANAGER CONTROL ROOM & DISPATCH                                */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {subView === 'control' && (
        <div className="space-y-4">
          {/* Attention KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="kpi-card">
              <div className="kpi-icon-wrap bg-rose-50 text-rose-600">
                <ShieldAlert size={20} />
              </div>
              <div className="kpi-content">
                <small>{t('Matukio Wazi', 'Open Incidents')}</small>
                <b className="tabular-nums">{openIncidents.length}</b>
                <span className="kpi-sub">
                  {openIncidents.filter(i => i.severity === 'Critical' || i.type === 'sos').length} {t('dharura kuu', 'critical / SOS')}
                </span>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon-wrap amber">
                <FuelIcon size={20} />
              </div>
              <div className="kpi-content">
                <small>{t('Mafuta & Hitilafu', 'Fuel & Mechanical')}</small>
                <b className="tabular-nums">
                  {openIncidents.filter(i => i.type === 'low_fuel' || i.type === 'breakdown').length}
                </b>
                <span className="kpi-sub">{t('Zinahitaji msaada', 'Need support / fuel')}</span>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon-wrap">
                <LifeBuoy size={20} />
              </div>
              <div className="kpi-content">
                <small>{t('Msaada Unaoendelea', 'Active Dispatches')}</small>
                <b className="tabular-nums">
                  {assistanceActions.filter(a => a.status !== 'Completed').length}
                </b>
                <span className="kpi-sub">{t('Boti za msaada ziwani', 'Support boats assigned')}</span>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon-wrap green">
                <Clock size={20} />
              </div>
              <div className="kpi-content">
                <small>{t('Zilizochelewa / Kimya', 'Overdue / Stale')}</small>
                <b className="tabular-nums">
                  {boats.filter(b => {
                    const loc = getLatestBoatLocation(s, b.id)
                    const fr = getLocationFreshness(loc?.capturedAt, loc?.signalQuality)
                    return fr.state === 'stale' || b.status === 'Overdue'
                  }).length}
                </b>
                <span className="kpi-sub">{t('Mawasiliano ya zamani >1h', 'Last ping > 1h ago')}</span>
              </div>
            </div>
          </div>

          {/* Toggleable Live Safety Map */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-800 m-0 flex items-center gap-2">
                <Navigation size={15} className="text-blue-700" />
                {t('Ramani ya Boti & Matukio ya Dharura', 'Live Incident & Rescue Vessel Map')}
              </h3>
              <button
                type="button"
                onClick={() => setShowMap(v => !v)}
                className="text-xs font-bold text-blue-800 hover:underline"
              >
                {showMap ? t('Ficha Ramani', 'Hide Map') : t('Onyesha Ramani', 'Show Map')}
              </button>
            </div>
            {showMap && (
              <FleetMap
                boats={boats}
                locationReports={locationReports}
                safetyIncidents={incidents}
                boatTrips={s?.boatTrips || []}
                selectedBoatId={controlBoatId || activeIncident?.boatId}
                compact
                onSelectBoat={idOrBoat => {
                  const bId = typeof idOrBoat === 'string' ? idOrBoat : idOrBoat?.id
                  if (bId) setControlBoatId(bId)
                  const openForBoat = incidents.find(i => i.boatId === bId && i.status !== 'Closed')
                  if (openForBoat) {
                    setSelectedIncidentId(openForBoat.id)
                  }
                }}
                onOpenBoatProfile={idOrBoat => {
                  const bId = typeof idOrBoat === 'string' ? idOrBoat : idOrBoat?.id
                  if (bId) openBoatProfile(bId, 'location')
                }}
                onDispatchAssistance={incOrBoat => {
                  const bId = incOrBoat?.boatId || incOrBoat?.id
                  const openForBoat = incOrBoat?.boatId ? incOrBoat : incidents.find(i => i.boatId === bId && i.status !== 'Closed')
                  if (openForBoat) {
                    setSelectedIncidentId(openForBoat.id)
                    setDispatchModalInc(openForBoat)
                  } else if (bId) {
                    setReportDefaultBoat(bId)
                    setReportDefaultType('low_fuel')
                    setReportModal(true)
                  }
                }}
                t={t}
              />
            )}
          </div>

          {/* Live Real GPS Ping Highlight Bar for Manager Control Room */}
          {latestRealGpsPing && (() => {
            const pingBoat = boats.find(b => b.id === latestRealGpsPing.boatId)
            const pingFresh = getLocationFreshness(latestRealGpsPing.capturedAt, latestRealGpsPing.signalQuality)
            return (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <MapPin size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <b className="text-emerald-950">
                        {t('Eneo Halisi Kutoka Boti:', 'Live GPS Ping Received:')} {pingBoat?.code || latestRealGpsPing.boatId} · {pingBoat?.name || ''}
                      </b>
                      <span className="text-[11px] font-bold text-emerald-700">{t(pingFresh.labelSw, pingFresh.labelEn)}</span>
                    </div>
                    <p className="text-emerald-900 m-0 mt-0.5 leading-snug break-words">
                      <b>{latestRealGpsPing.areaName}</b> · <span className="font-mono">{Number(latestRealGpsPing.lat).toFixed(5)}, {Number(latestRealGpsPing.lng).toFixed(5)}</span> (±{latestRealGpsPing.accuracyM}m)
                      {latestRealGpsPing.reporterName ? ` · ${latestRealGpsPing.reporterName}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (latestRealGpsPing.boatId) setControlBoatId(latestRealGpsPing.boatId)
                    setShowMap(true)
                    setFilterStatus('gps')
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <Navigation size={13} /> {t('Ona Kwenye Ramani', 'Locate on Map')}
                </button>
              </div>
            )
          })()}

          {/* Main Split Workspace: Left = Incident Queue / Live GPS Feed, Right = Incident Lifecycle Command */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Queue */}
            <div className="lg:col-span-5 panel p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900 m-0">
                  {filterStatus === 'gps' ? t('Eneo Mubashara (GPS)', 'Live Vessel GPS') : t('Foleni ya Matukio', 'Incident Queue')}
                </h3>
                <div className="grid grid-cols-4 sm:inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold w-full sm:w-auto">
                  {[
                    { id: 'active', label: t('Wazi', 'Active') },
                    { id: 'gps', label: t('GPS', 'GPS') },
                    { id: 'closed', label: t('Funga', 'Closed') },
                    { id: 'all', label: t('Zote', 'All') },
                  ].map(fTab => (
                    <button
                      key={fTab.id}
                      type="button"
                      onClick={() => setFilterStatus(fTab.id)}
                      className={`px-2 py-1.5 sm:py-1 rounded-md text-center transition ${
                        filterStatus === fTab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                      }`}
                    >
                      {fTab.label}
                    </button>
                  ))}
                </div>
              </div>

              {filterStatus === 'gps' ? (
                <div className="space-y-2 max-h-[340px] lg:max-h-[540px] overflow-y-auto pr-0.5">
                  {liveGpsLocations.map(loc => {
                    const b = boats.find(x => x.id === loc.boatId)
                    const fr = getLocationFreshness(loc.capturedAt, loc.signalQuality)
                    const isRealLive = (loc.source || '').includes('Live')
                    const isSelectedBoat = (controlBoatId || activeIncident?.boatId) === loc.boatId
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => {
                          if (loc.boatId) setControlBoatId(loc.boatId)
                          const boatInc = incidents.find(i => i.boatId === loc.boatId && i.status !== 'Closed') || incidents.find(i => i.boatId === loc.boatId)
                          if (boatInc) setSelectedIncidentId(boatInc.id)
                        }}
                        className={`w-full text-left p-3 rounded-xl border transition ${
                          isSelectedBoat
                            ? 'bg-emerald-50/70 border-emerald-500 ring-1 ring-emerald-500 shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[11px] font-extrabold text-slate-700">{b?.code || b?.regNo || loc.boatId}</span>
                              <Badge variant={isRealLive ? 'green' : 'blue'}>{loc.source || 'GPS'}</Badge>
                            </div>
                            <b className="text-xs sm:text-sm text-slate-900 block mt-1 leading-snug break-words">
                              {loc.areaName || b?.landingSite}
                            </b>
                            <span className="font-mono text-[11px] text-slate-600 block mt-0.5">
                              {Number(loc.lat).toFixed(5)}, {Number(loc.lng).toFixed(5)} · ±{loc.accuracyM || 15}m
                            </span>
                            {loc.reporterName && (
                              <span className="text-[11px] text-slate-500 block mt-0.5">{loc.reporterName}</span>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <span className={`text-[11px] font-bold block ${fr.state === 'live' ? 'text-emerald-700' : 'text-slate-500'}`}>
                              {t(fr.labelSw, fr.labelEn)}
                            </span>
                            <span className="block text-[10px] font-mono text-slate-400 mt-1">
                              {fmtT(loc.capturedAt)}
                            </span>
                          </div>
                        </div>
                      </button>
                    )
                  })}
                  {liveGpsLocations.length === 0 && (
                    <div className="p-6 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                      {t('Hakuna taarifa za GPS zilizotumwa bado.', 'No GPS pings received yet.')}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2 max-h-[320px] lg:max-h-[540px] overflow-y-auto pr-0.5">
                  {filteredIncidents.map(inc => {
                    const b = boats.find(x => x.id === inc.boatId)
                    const selected = activeIncident?.id === inc.id
                    const fr = getLocationFreshness(inc.capturedAt, inc.locationSource === 'None' ? 'None' : 'Strong')
                    const typePair = INCIDENT_TYPE_LABELS[inc.type] || [inc.type, inc.type]
                    return (
                      <button
                        key={inc.id}
                        type="button"
                        onClick={() => {
                          setSelectedIncidentId(inc.id)
                          if (inc.boatId) setControlBoatId(inc.boatId)
                        }}
                        className={`w-full text-left p-3 rounded-xl border transition ${
                          selected
                            ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500 shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[11px] font-bold text-slate-500">{inc.ref}</span>
                              <Badge variant={INCIDENT_BADGE[inc.severity] || 'blue'}>{inc.severity}</Badge>
                              {inc.offlinePending && (
                                <Badge variant="amber">{t('Foleni ya Simu', 'Queued')}</Badge>
                              )}
                            </div>
                            <b className="text-sm text-slate-900 block mt-1 leading-snug break-words">
                              {b?.code || b?.regNo || inc.boatId} · {t(typePair[0], typePair[1])}
                            </b>
                            <span className="text-[11px] text-slate-500 block leading-snug break-words">
                              {inc.areaName || b?.landingSite} · {t(fr.labelSw, fr.labelEn)}
                            </span>
                          </div>

                          <div className="text-right shrink-0">
                            <Badge variant={inc.status === 'Closed' ? 'green' : inc.status === 'Reported' ? 'red' : 'amber'}>
                              {inc.status}
                            </Badge>
                            <span className="block text-[10px] font-mono text-slate-400 mt-1">
                              {fmtT(inc.capturedAt)}
                            </span>
                          </div>
                        </div>
                      </button>
                    )
                  })}

                  {filteredIncidents.length === 0 && (
                    <div className="p-6 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                      {t('Hakuna matukio katika kundi hili.', 'No incidents in this filter view.')}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Detailed Lifecycle Workspace */}
            <div className="lg:col-span-7 space-y-4">
              {activeIncident ? (
                <div className="panel p-4 space-y-4">
                  {/* Top Title & Quick Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-blue-900">{activeIncident.ref}</span>
                        <Badge variant={INCIDENT_BADGE[activeIncident.severity] || 'blue'}>{activeIncident.severity}</Badge>
                        <Badge variant={activeIncident.status === 'Closed' ? 'green' : 'amber'}>
                          {activeIncident.status}
                        </Badge>
                        {activeIncident.syncState && (
                          <span className="text-[11px] font-semibold text-slate-500">
                            · {activeIncident.syncState}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900 m-0 mt-1">
                        {incBoat?.code || incBoat?.regNo} {incBoat?.name} —{' '}
                        {t(...(INCIDENT_TYPE_LABELS[activeIncident.type] || [activeIncident.type, activeIncident.type]))}
                      </h3>
                      <p className="text-xs text-slate-500 m-0 mt-0.5">
                        {t('Mripoti:', 'Reported by:')} <b>{activeIncident.reporterName}</b>
                        {incTrip && <> · {t('Safari:', 'Trip:')} <b className="font-mono">{incTrip.tripNo}</b></>}
                        {activeIncident.assignedManager && <> · {t('Msimamizi:', 'Manager:')} <b>{activeIncident.assignedManager}</b></>}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
                      {incBoat && (
                        <button
                          type="button"
                          onClick={() => openBoatProfile(incBoat.id, 'location')}
                          className="btn-secondary justify-center min-h-[40px] text-xs py-1.5 px-3"
                        >
                          <ExternalLink size={13} /> {t('Wasifu wa Boti', 'Boat Profile')}
                        </button>
                      )}
                      {incBoat?.captainPhone && (
                        <a
                          href={`tel:${incBoat.captainPhone.replace(/\s+/g, '')}`}
                          className="btn-secondary justify-center min-h-[40px] text-xs py-1.5 px-3 no-underline"
                        >
                          <Phone size={13} /> {t('Piga Nahodha', 'Call Captain')}
                        </a>
                      )}
                    </div>
                  </div>

                  {/* 7-Step Lifecycle Stepper */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 overflow-x-auto no-scrollbar">
                    <div className="flex items-center justify-between min-w-[540px] gap-1">
                      {INCIDENT_STEPS.map((step, idx) => {
                        const done = idx < incStepIdx || activeIncident.status === 'Closed'
                        const current = idx === incStepIdx && activeIncident.status !== 'Closed'
                        return (
                          <div key={step} className="flex-1 flex items-center gap-1.5">
                            <div className="flex flex-col items-center text-center flex-1">
                              <div
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition ${
                                  done
                                    ? 'bg-emerald-600 text-white'
                                    : current
                                      ? 'bg-blue-700 text-white ring-4 ring-blue-200'
                                      : 'bg-slate-200 text-slate-500'
                                }`}
                              >
                                {done ? <Check size={12} /> : idx + 1}
                              </div>
                              <span
                                className={`text-[10px] mt-1 leading-tight font-semibold ${
                                  current ? 'text-blue-900 font-bold' : done ? 'text-emerald-700' : 'text-slate-400'
                                }`}
                              >
                                {step}
                              </span>
                            </div>
                            {idx < INCIDENT_STEPS.length - 1 && (
                              <div className={`h-0.5 w-4 shrink-0 ${done ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Telemetry + Description Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">{t('Eneo & GPS', 'Position & Freshness')}</span>
                      <b className="text-slate-900 block mt-0.5">{activeIncident.areaName || incBoat?.landingSite}</b>
                      <span className="font-mono text-[11px] text-slate-600 block mt-0.5">
                        {activeIncident.lat != null ? `${Number(activeIncident.lat).toFixed(4)}, ${Number(activeIncident.lng).toFixed(4)} (±${activeIncident.accuracyM || 15}m)` : t('Hakuna GPS', 'No coordinates')}
                      </span>
                      <span className={`text-[11px] font-semibold block mt-1 ${
                        incFreshness.state === 'live' ? 'text-emerald-700'
                          : incFreshness.state === 'recent' ? 'text-amber-700'
                            : 'text-rose-700'
                      }`}>
                        {t(incFreshness.labelSw, incFreshness.labelEn)}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">{t('Hali ya Boti', 'Vessel Telemetry')}</span>
                      <b className="text-slate-900 block mt-0.5">{incBoat?.status || 'Unknown'}</b>
                      <span className="text-slate-600 block mt-0.5">
                        {t('Mafuta:', 'Fuel Est:')} <b className="font-mono">{activeIncident.fuelRemainingL ?? incBoat?.estimatedFuelL ?? 0} L</b>
                      </span>
                      <span className="text-slate-500 block mt-0.5">
                        {t('Chanzo:', 'Source:')} {activeIncident.locationSource || 'GPS'}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">{t('Maelezo ya Tukio', 'Incident Report')}</span>
                      <p className="text-slate-700 m-0 mt-0.5 leading-relaxed">
                        {activeIncident.description || activeIncident.engineSymptoms || t('Hakuna maelezo ya ziada.', 'No additional notes.')}
                      </p>
                    </div>
                  </div>

                  {/* Linked Assistance Dispatch Card + Authoritative Operational Actions */}
                  {activeIncident.status !== 'Closed' && (
                    <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-blue-950">
                          {t('Hatua za Kufanya (Chumba cha Udhibiti)', 'Control Room Response Actions')}
                        </span>
                        {incAssistance && (
                          <span className="font-mono text-xs font-bold text-blue-800">
                            {incAssistance.ref} · {incAssistance.supportBoatCode} ({incAssistance.status})
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-stretch lg:items-center gap-2">
                        {activeIncident.status === 'Reported' && (
                          <button
                            type="button"
                            onClick={() => a.acknowledgeIncident(activeIncident.id, me?.name)}
                            className="btn-primary w-full lg:w-auto justify-center min-h-[44px] text-xs py-2 px-3 bg-blue-700 hover:bg-blue-800"
                          >
                            <CheckCircle2 size={14} /> {t('Thibitisha Kupokea', 'Acknowledge')}
                          </button>
                        )}

                        {!incAssistance && (
                          <button
                            type="button"
                            onClick={() => setDispatchModalInc(activeIncident)}
                            className="btn-accent w-full lg:w-auto justify-center min-h-[44px] text-xs py-2 px-3"
                          >
                            <LifeBuoy size={14} /> {t('Tuma Boti ya Msaada', 'Dispatch Assistance')}
                          </button>
                        )}

                        {incAssistance && incAssistance.status === 'Dispatched' && (
                          <button
                            type="button"
                            onClick={() => a.updateAssistanceProgress(incAssistance.id, 'Arrived', 'Support vessel arrived alongside')}
                            className="btn-primary w-full lg:w-auto justify-center min-h-[44px] text-xs py-2 px-3 bg-indigo-700 hover:bg-indigo-800"
                          >
                            <Ship size={14} /> {t('Boti Imefika', 'Mark Arrived')}
                          </button>
                        )}

                        {incAssistance && incAssistance.status === 'Arrived' && (
                          <button
                            type="button"
                            onClick={() => a.updateAssistanceProgress(incAssistance.id, 'Completed', 'Field assistance completed')}
                            className="btn-primary w-full lg:w-auto justify-center min-h-[44px] text-xs py-2 px-3 bg-emerald-600 hover:bg-emerald-700"
                          >
                            <CheckCircle2 size={14} /> {t('Tatizo Limetatuliwa', 'Mark Resolved')}
                          </button>
                        )}

                        {/* Direct Link to ONE Authoritative Fuel Form */}
                        <button
                          type="button"
                          onClick={() => setFuelModalCtx({
                            boatId: activeIncident.boatId,
                            tripId: activeIncident.tripId || '',
                            incidentId: activeIncident.id,
                            incidentRef: activeIncident.ref,
                            assistanceId: incAssistance?.id || '',
                            assistanceRef: incAssistance?.ref || '',
                          })}
                          className="btn-secondary w-full lg:w-auto justify-center min-h-[44px] text-xs py-2 px-3 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                        >
                          <FuelIcon size={14} /> {t('Toa Mafuta ya Msaada', 'Issue Assistance Fuel')}
                        </button>

                        {/* Direct Link to ONE Authoritative Maintenance Work Order Form */}
                        <button
                          type="button"
                          onClick={() => setWorkOrderCtx({
                            boatId: activeIncident.boatId,
                            incidentId: activeIncident.id,
                            incidentRef: activeIncident.ref,
                            assistanceId: incAssistance?.id || '',
                          })}
                          className="btn-secondary w-full lg:w-auto justify-center min-h-[44px] text-xs py-2 px-3"
                        >
                          <Wrench size={14} /> {t('Fungua Kazi ya Matengenezo', 'Log Work Order')}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setClosureNotes('Assistance completed, vessel fuel & safety verified.')
                            setCloseModalInc(activeIncident)
                          }}
                          className="btn-primary w-full lg:w-auto justify-center min-h-[44px] text-xs py-2 px-3 bg-emerald-700 hover:bg-emerald-800"
                        >
                          <ShieldCheck size={14} /> {t('Funga Tukio', 'Close & Verify')}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Linked Fuel & Maintenance Records (Zero Duplication Proof) */}
                  {(incFuelIssues.length > 0 || incWorkOrders.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {incFuelIssues.length > 0 && (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                          <span className="font-bold text-slate-700 flex items-center gap-1.5">
                            <FuelIcon size={13} className="text-amber-600" /> {t('Mafuta Yaliyounganishwa', 'Linked Fuel Issues')}
                          </span>
                          {incFuelIssues.map(fi => (
                            <div key={fi.id} className="flex justify-between items-center bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                              <span className="font-mono font-bold text-blue-900">{fi.no}</span>
                              <span className="font-mono text-slate-700">{fi.litres} L · {tzs(fi.total)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {incWorkOrders.length > 0 && (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                          <span className="font-bold text-slate-700 flex items-center gap-1.5">
                            <Wrench size={13} className="text-blue-700" /> {t('Matengenezo Yaliyounganishwa', 'Linked Work Orders')}
                          </span>
                          {incWorkOrders.map(wo => (
                            <div key={wo.id} className="flex justify-between items-center bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                              <span className="font-mono font-bold text-slate-900">{wo.no} · {wo.title}</span>
                              <Badge variant={wo.status === 'Completed' ? 'green' : 'amber'}>{wo.status}</Badge>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Full Chronological Timeline */}
                  <div className="space-y-2 pt-1">
                    <span className="text-xs font-extrabold text-slate-800 block">
                      {t('Historia Kamili ya Tukio', 'Incident Audit Timeline')}
                    </span>
                    <div className="space-y-2 border-l-2 border-slate-200 pl-3 ml-1.5">
                      {(activeIncident.timeline || []).map((ev, idx) => (
                        <div key={idx} className="relative text-xs">
                          <span className="absolute -left-[19px] top-1 w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-white" />
                          <div className="flex items-center justify-between gap-2">
                            <b className="text-slate-900">{ev.action}</b>
                            <span className="font-mono text-[10px] text-slate-400">{fmtT(ev.at)}</span>
                          </div>
                          <span className="text-[11px] text-slate-500 block">{ev.by}</span>
                          {ev.note && <p className="text-slate-600 m-0 mt-0.5">{ev.note}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="panel p-8 text-center text-sm text-slate-500">
                  {t('Chagua tukio upande wa kushoto kuona maelezo.', 'Select an incident from the queue to inspect.')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* VIEW 2: CAPTAIN & CREW USALAMA PORTAL (Clear, Guided, Low-Clutter UI)  */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {subView === 'captain' && (() => {
        const boatStatusText =
          captainBoat?.status === 'Assistance Needed'
            ? t('Inahitaji Msaada', 'Needs Assistance')
            : captainBoat?.status === 'At Sea'
              ? t('Iko Ziwani', 'At Sea')
              : captainBoat?.status === 'Maintenance'
                ? t('Matengenezo', 'Maintenance')
                : t('Bandarini / Tayari', 'Docked / Ready')

        const boatStatusTone =
          captainBoat?.status === 'Assistance Needed'
            ? 'text-rose-700'
            : captainBoat?.status === 'At Sea'
              ? 'text-blue-700'
              : 'text-emerald-700'

        const areaText = captainLatestLoc?.areaName || captainBoat?.landingSite || t('Ziwani', 'On Lake')
        const crewCount = captainBoat?.crewMembers?.length || captainTrip?.crewCount || 1
        const visibleHistory = showAllCaptainHistory ? captainHistory : captainHistory.slice(0, 4)

        const historyIconMeta = item => {
          if (item.type === 'sos' || item.type === 'medical') {
            return { bg: 'bg-rose-50 text-rose-600', Icon: ShieldAlert }
          }
          if (item.type === 'low_fuel') {
            return { bg: 'bg-amber-50 text-amber-700', Icon: FuelIcon }
          }
          if (item.type === 'breakdown') {
            return { bg: 'bg-orange-50 text-orange-600', Icon: Wrench }
          }
          if (item.type === 'safe_checkin') {
            return { bg: 'bg-emerald-50 text-emerald-700', Icon: CheckCircle2 }
          }
          return { bg: 'bg-blue-50 text-blue-700', Icon: MapPin }
        }

        const historyStatusText = item => {
          if (item.syncState === 'Acknowledged') return { text: t('Meneja Ameona', 'Seen by Shore'), cls: 'text-emerald-700' }
          if (item.syncState === 'Delivered' || item.syncState === 'Sent') return { text: t('Imefika', 'Delivered'), cls: 'text-blue-700' }
          return { text: t('Inasubiri', 'Queued'), cls: 'text-amber-700' }
        }

        return (
          <div className="max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start pb-6">
            {/* LEFT / PRIMARY COLUMN: Boat Status + Clear Grouped Action Buttons */}
            <div className="lg:col-span-7 space-y-4">
              {/* Vessel Readiness Card (Single Clean Surface — No Card-inside-Card Clutter) */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3.5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#052d56] text-white flex items-center justify-center shrink-0">
                      <Ship size={22} />
                    </div>
                    <div className="min-w-0">
                      {boundBoatId ? (
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 m-0 leading-snug break-words">
                          {captainBoat?.name}
                        </h2>
                      ) : (
                        <select
                          value={captainBoat?.id || ''}
                          onChange={e => setCaptainBoatId(e.target.value)}
                          className="font-extrabold text-base sm:text-lg text-slate-900 bg-transparent border-0 p-0 focus:outline-none cursor-pointer max-w-full"
                        >
                          {boats.map(b => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.code || b.regNo})
                            </option>
                          ))}
                        </select>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                        <span className="font-mono font-semibold text-slate-700">{captainBoat?.code || captainBoat?.regNo}</span>
                        <span aria-hidden="true">·</span>
                        <span className="break-words">{me?.name || captainBoat?.captain}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-bold ${boatStatusTone}`}>{boatStatusText}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setVoiceOn(v => !v)}
                    aria-label={voiceOn ? t('Zima Sauti', 'Mute Voice') : t('Washa Sauti', 'Enable Voice')}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border shrink-0 transition whitespace-nowrap ${
                      voiceOn
                        ? 'bg-blue-50 border-blue-200 text-blue-900'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    {voiceOn ? <Volume2 size={15} className="shrink-0" /> : <VolumeX size={15} className="shrink-0" />}
                    <span>{voiceOn ? t('Sauti', 'Voice') : t('Kimya', 'Muted')}</span>
                  </button>
                </div>

                {/* Unboxed Summary Strip: Full-width Area on mobile so Eneo la Sasa never truncates */}
                <div className="grid grid-cols-2 sm:grid-cols-12 pt-3 border-t border-slate-100 text-xs">
                  <div className="col-span-2 sm:col-span-6 pb-2.5 sm:pb-0 sm:pr-3 border-b sm:border-b-0 sm:border-r border-slate-200/80 min-w-0">
                    <span className="text-[11px] text-slate-500 block">{t('Eneo la Sasa', 'Area')}</span>
                    <b className="text-slate-900 block mt-0.5 leading-snug break-words">{areaText}</b>
                  </div>
                  <div className="col-span-1 sm:col-span-3 pt-2.5 sm:pt-0 pr-2.5 sm:px-3 border-r border-slate-200/80 min-w-0">
                    <span className="text-[11px] text-slate-500 block">{t('Mafuta', 'Fuel')}</span>
                    <b className="font-mono tabular-nums text-slate-900 block mt-0.5">
                      {captainBoat?.estimatedFuelL ?? 0} L
                    </b>
                  </div>
                  <div className="col-span-1 sm:col-span-3 pt-2.5 sm:pt-0 pl-2.5 sm:pl-3 min-w-0">
                    <span className="text-[11px] text-slate-500 block">{t('Wahudumu', 'Crew')}</span>
                    <b className="font-mono tabular-nums text-slate-900 block mt-0.5">
                      {crewCount} {t('watu', 'crew')}
                    </b>
                  </div>
                </div>
              </div>

              {/* Active Alert / Rescue Status (Shown ONLY when help is in progress) */}
              {captainLatestOpenInc && (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <b className="text-sm text-rose-950">
                      {t(...(INCIDENT_TYPE_LABELS[captainLatestOpenInc.type] || [captainLatestOpenInc.type, captainLatestOpenInc.type]))}
                    </b>
                    <span className="text-[11px] font-bold text-rose-700 shrink-0">
                      {captainRescueDispatch ? t('Msaada Unakuja', 'Help on the Way') : t('Kituo Kimeona', 'Shore Notified')}
                    </span>
                  </div>
                  <p className="text-rose-900 m-0 leading-relaxed">
                    {captainRescueDispatch
                      ? t(
                          `Boti ya msaada ${captainRescueDispatch.supportBoatCode} inakuja eneo lenu (takriban dakika ${captainRescueDispatch.etaMinutes}).`,
                          `Support boat ${captainRescueDispatch.supportBoatCode} is on the way (ETA ${captainRescueDispatch.etaMinutes} min).`
                        )
                      : t(
                          'Taarifa yako imefika kwa meneja wa usalama. Kaa tayari kupokea simu au msaada.',
                          'Your alert reached the safety manager. Stay ready for a call or rescue boat.'
                        )}
                  </p>
                </div>
              )}

              {/* Offline Queue & SMS Fallback (Shown ONLY when offline or reports pending) */}
              {(effectivelyOffline || pendingSyncCount > 0) && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 font-bold min-w-0">
                    <WifiOff size={16} className="text-amber-700 shrink-0" />
                    <span className="leading-snug break-words">
                      {effectivelyOffline
                        ? t('Mtandao hakuna — taarifa zitatumwa mtandao ukirudi', 'No internet — saved on phone until signal returns')
                        : t(`Taarifa ${pendingSyncCount} zinangoja kutumwa`, `${pendingSyncCount} reports waiting to sync`)}
                    </span>
                  </div>
                  {!effectivelyOffline && pendingSyncCount > 0 && (
                    <button
                      type="button"
                      onClick={() => syncNow()}
                      disabled={syncing}
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-600 text-white font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                    >
                      <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} /> {t('Tuma Sasa', 'Sync Now')}
                    </button>
                  )}
                </div>
              )}

              {/* Live Confirmation Banner */}
              {captainBanner && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs animate-fade-slide flex items-center gap-3 ${
                    captainBanner.tone === 'rose'
                      ? 'bg-rose-50 border-rose-300 text-rose-950'
                      : captainBanner.tone === 'amber'
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  }`}
                >
                  <CheckCircle2 size={20} className="shrink-0" />
                  <div className="min-w-0">
                    <b className="block text-sm">{captainBanner.title}</b>
                    <span className="block mt-0.5 text-[11px] opacity-85 leading-snug break-words">
                      {captainBanner.detail || areaText}
                    </span>
                  </div>
                </div>
              )}

              {/* GROUP 1: DAILY CHECK-IN & LOCATION */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-600 m-0 px-0.5">
                  {t('1. Hali ya Kawaida na Eneo', '1. Daily Check-in & Location')}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={Boolean(captainBusy)}
                    onClick={handleCaptainSafeCheckIn}
                    className="min-h-[96px] w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white p-4 text-left flex flex-col justify-between gap-2.5 shadow-sm transition disabled:opacity-60"
                  >
                    <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                      <CheckCircle2 size={22} />
                    </div>
                    <div>
                      <b className="text-[15px] font-extrabold block leading-tight">
                        {captainBusy === 'safe' ? t('Inatuma...', 'Sending...') : t('Tuko Salama', "We're Safe")}
                      </b>
                      <span className="text-[11px] text-emerald-100 block mt-0.5 leading-snug">
                        {t('Sema mko salama', 'Confirm crew is safe')}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(captainBusy)}
                    onClick={handleCaptainSendLocation}
                    className="min-h-[96px] w-full rounded-2xl bg-[#052d56] hover:bg-[#042242] active:scale-[0.98] text-white p-4 text-left flex flex-col justify-between gap-2.5 shadow-sm transition disabled:opacity-60"
                  >
                    <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                      <Navigation size={21} className={`text-[#18b8b2] ${captainBusy === 'loc' ? 'animate-pulse' : ''}`} />
                    </div>
                    <div>
                      <b className="text-[15px] font-extrabold block leading-tight">
                        {captainBusy === 'loc' ? t('Inanasa GPS...', 'Reading GPS...') : t('Tuma Eneo', 'Send Location')}
                      </b>
                      <span className="text-[11px] text-sky-200 block mt-0.5 leading-snug">
                        {captainBusy === 'loc' ? t('Inatuma eneo halisi', 'Getting real position') : t('Onyesha boti ilipo', 'Share real GPS pin')}
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* GROUP 2: NEED HELP (FUEL / BREAKDOWN) */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-600 m-0 px-0.5">
                  {t('2. Omba Msaada (Mafuta au Hitilafu)', '2. Request Help (Fuel or Breakdown)')}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={Boolean(captainBusy)}
                    onClick={() => {
                      speakSwahili('Chagua mafuta yaliyobaki kisha tuma.', voiceOn)
                      setReportDefaultBoat(captainBoat?.id || '')
                      setReportDefaultType('low_fuel')
                      setReportModal(true)
                    }}
                    className="min-h-[96px] w-full rounded-2xl bg-amber-400 hover:bg-amber-500 active:scale-[0.98] text-[#042242] p-4 text-left flex flex-col justify-between gap-2.5 shadow-sm transition disabled:opacity-60"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#042242]/10 flex items-center justify-center shrink-0">
                      <FuelIcon size={22} />
                    </div>
                    <div>
                      <b className="text-[15px] font-extrabold block leading-tight">{t('Mafuta Yanaisha', 'Low Fuel')}</b>
                      <span className="text-[11px] text-[#042242]/80 font-semibold block mt-0.5 leading-snug">
                        {t('Omba mafuta haraka', 'Request fuel resupply')}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(captainBusy)}
                    onClick={() => {
                      speakSwahili('Chagua kilichoharibika kisha tuma.', voiceOn)
                      setReportDefaultBoat(captainBoat?.id || '')
                      setReportDefaultType('breakdown')
                      setReportModal(true)
                    }}
                    className="min-h-[96px] w-full rounded-2xl bg-orange-600 hover:bg-orange-700 active:scale-[0.98] text-white p-4 text-left flex flex-col justify-between gap-2.5 shadow-sm transition disabled:opacity-60"
                  >
                    <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                      <Wrench size={22} />
                    </div>
                    <div>
                      <b className="text-[15px] font-extrabold block leading-tight">{t('Boti Imeharibika', 'Breakdown')}</b>
                      <span className="text-[11px] text-orange-100 block mt-0.5 leading-snug">
                        {t('Tatizo la injini/boti', 'Engine or hull issue')}
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* GROUP 3: EMERGENCY SOS & DIRECT CALL */}
              <div className="space-y-2.5 pt-1">
                <h3 className="text-xs font-bold text-rose-700 m-0 px-0.5">
                  {t('3. Dharura ya Hatari & Mawasiliano ya Moja kwa Moja', '3. Emergency Distress & Direct Call')}
                </h3>

                <button
                  type="button"
                  disabled={Boolean(captainBusy)}
                  onClick={() => setSosConfirmOpen(true)}
                  className="sos-pulse-btn min-h-[78px] w-full rounded-2xl bg-rose-600 hover:bg-rose-700 active:scale-[0.99] text-white px-5 py-3.5 flex items-center justify-between gap-3 shadow-md transition disabled:opacity-60"
                >
                  <div className="flex items-center gap-3.5 text-left min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                      <ShieldAlert size={26} />
                    </div>
                    <div className="min-w-0">
                      <b className="text-base sm:text-lg font-black tracking-tight block leading-tight">
                        {t('DHARURA KUU (SOS)', 'EMERGENCY SOS')}
                      </b>
                      <span className="text-xs text-rose-100 block mt-0.5">
                        {t('Bonyeza kama mko hatarini — uokoaji utatumwa haraka', 'Tap only in danger — dispatches immediate rescue')}
                      </span>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white text-rose-700 text-xs font-black shrink-0">SOS</span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <a
                    href="tel:+255754301100"
                    className="min-h-[48px] px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 text-slate-900 text-xs font-bold flex items-center justify-center gap-2 no-underline transition text-center"
                  >
                    <Phone size={15} className="text-blue-700 shrink-0" />
                    <span className="leading-tight break-words">{t('Piga Simu Kituoni', 'Call Control Room')}</span>
                  </a>
                  <a
                    href={`sms:+255754301100?body=${encodeURIComponent(`${captainBoat?.code || 'BOAT'} ${areaText} NEED HELP`)}`}
                    className="min-h-[48px] px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-amber-300 hover:bg-amber-50/40 text-slate-900 text-xs font-bold flex items-center justify-center gap-2 no-underline transition text-center"
                  >
                    <MessageSquare size={15} className="text-amber-600 shrink-0" />
                    <span className="leading-tight break-words">{t('Tuma SMS ya Dharura', 'Send Help SMS')}</span>
                  </a>
                </div>
              </div>
            </div>

            {/* RIGHT / SECONDARY COLUMN: Clean Recent Updates + Simple 3-Step Guide */}
            <div className="lg:col-span-5 space-y-4">
              {/* Clean Recent Updates Feed */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 m-0">
                      {t('Taarifa Zilizotumwa', 'Recent Updates')}
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      {captainBoat?.code || captainBoat?.regNo} · {t('Hali ya ujumbe wako', 'Delivery status')}
                    </span>
                  </div>
                  {captainHistory.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setShowAllCaptainHistory(v => !v)}
                      className="text-xs font-bold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      {showAllCaptainHistory ? t('Punguza', 'Show less') : t(`Ona zote (${captainHistory.length})`, `View all (${captainHistory.length})`)}
                    </button>
                  )}
                </div>

                {visibleHistory.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    {t('Hakuna taarifa zilizotumwa bado.', 'No updates sent yet.')}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {visibleHistory.map(item => {
                      const { bg, Icon } = historyIconMeta(item)
                      const st = historyStatusText(item)
                      return (
                        <div key={item.id} className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-9 h-9 rounded-full ${bg} flex items-center justify-center shrink-0`}>
                              <Icon size={16} />
                            </div>
                            <div className="min-w-0">
                              <b className="text-slate-900 block leading-snug">{item.title}</b>
                              <span className="text-[11px] text-slate-500 block leading-snug break-words mt-0.5">
                                {item.area ? `${item.area} · ` : ''}{fmtT(item.at)}
                                {item.acknowledgedBy ? ` · ${item.acknowledgedBy}` : ''}
                              </span>
                            </div>
                          </div>
                          <span className={`text-[11px] font-bold shrink-0 whitespace-nowrap ${st.cls}`}>
                            {st.text}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Simple 3-Step Usage Guide */}
              <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-4 space-y-2.5 text-xs">
                <h4 className="text-xs font-extrabold text-slate-900 m-0">
                  {t('Mwongozo Mfupi wa Usalama', 'Quick Safety Guide')}
                </h4>
                <div className="space-y-2 text-slate-600">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px] flex items-center justify-center shrink-0">1</span>
                    <p className="m-0 leading-relaxed">
                      <b className="text-slate-800">{t('Kila safari:', 'Every trip:')}</b>{' '}
                      {t('Bonyeza "Tuma Eneo" au "Tuko Salama" ili kituo kione mpo salama.', 'Tap "Send Location" or "We\'re Safe" so shore control sees you.')}
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px] flex items-center justify-center shrink-0">2</span>
                    <p className="m-0 leading-relaxed">
                      <b className="text-slate-800">{t('Tatizo mapema:', 'Early help:')}</b>{' '}
                      {t('Tumia "Mafuta Yanaisha" au "Boti Imeharibika" kabla hali haijawa mbaya.', 'Use "Low Fuel" or "Breakdown" before the situation becomes critical.')}
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-rose-100 text-rose-800 font-bold text-[11px] flex items-center justify-center shrink-0">3</span>
                    <p className="m-0 leading-relaxed">
                      <b className="text-slate-800">{t('Hatari kubwa:', 'True danger:')}</b>{' '}
                      {t('Bonyeza "SOS" au "Piga Simu Kituoni" kupata boti ya uokoaji mara moja.', 'Tap "SOS" or "Call Control Room" for immediate rescue dispatch.')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ─── SHARED AUTHORITATIVE MODALS ───────────────────────────────────── */}
      <SafetyIncidentModal
        open={reportModal}
        onClose={() => setReportModal(false)}
        defaultBoatId={reportDefaultBoat}
        defaultType={reportDefaultType}
        simpleMode={subView === 'captain'}
        onSuccess={res => {
          if (res?.incident?.id) setSelectedIncidentId(res.incident.id)
          if (subView === 'captain') {
            const localSaved = Boolean(res?.offlineQueued || effectivelyOffline)
            speakSwahili('Taarifa yako imetumwa.', voiceOn)
            setCaptainBanner({
              tone: localSaved ? 'amber' : 'blue',
              title: localSaved
                ? t('Imehifadhiwa — Itatumwa Mtandao Ukirudi', 'Saved Locally — Auto-Syncs on Signal')
                : t('Taarifa Yako Imepokelewa Kituoni!', 'Report Delivered to Control Room!'),
              detail: res?.incident?.areaName || captainBoat?.name || '',
            })
          }
        }}
      />

      <AssistanceDispatchModal
        open={Boolean(dispatchModalInc)}
        onClose={() => setDispatchModalInc(null)}
        incident={dispatchModalInc}
      />

      <FuelIssueModal
        open={Boolean(fuelModalCtx)}
        onClose={() => setFuelModalCtx(null)}
        defaultBoatId={fuelModalCtx?.boatId || ''}
        defaultTripId={fuelModalCtx?.tripId || ''}
        incidentId={fuelModalCtx?.incidentId || ''}
        incidentRef={fuelModalCtx?.incidentRef || ''}
        assistanceId={fuelModalCtx?.assistanceId || ''}
        assistanceRef={fuelModalCtx?.assistanceRef || ''}
      />

      <WorkOrderModal
        open={Boolean(workOrderCtx)}
        onClose={() => setWorkOrderCtx(null)}
        defaultBoatId={workOrderCtx?.boatId || ''}
        incidentId={workOrderCtx?.incidentId || ''}
        incidentRef={workOrderCtx?.incidentRef || ''}
        assistanceId={workOrderCtx?.assistanceId || ''}
      />

      {/* SOS Confirmation Modal (prevents accidental bump while remaining 2-tap fast) */}
      {sosConfirmOpen && (
        <Modal
          title={t('Thibitisha Dharura SOS', 'Confirm Emergency SOS')}
          subtitle={`${captainBoat?.code || captainBoat?.regNo} · ${captainBoat?.name}`}
          onClose={() => setSosConfirmOpen(false)}
          maxWidth="max-w-sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 leading-relaxed">
              {t(
                'Bonyeza "Tuma SOS Sasa" kama mko hatarini. Kituo kitapokea alama yenu na kutuma boti ya uokoaji haraka.',
                'Tap "Send SOS Now" if your crew is in danger. Shore control will receive your live GPS and dispatch rescue immediately.'
              )}
            </div>
            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2">
              <button type="button" onClick={() => setSosConfirmOpen(false)} className="btn-secondary justify-center min-h-[46px]">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleCaptainEmergencySos}
                className="btn-primary bg-rose-600 hover:bg-rose-700 font-extrabold justify-center min-h-[46px]"
              >
                <ShieldAlert size={15} /> {t('Tuma SOS Sasa', 'Send SOS Now')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Incident Closure & Verification Modal */}
      {closeModalInc && (
        <Modal
          title={t(`Funga Tukio · ${closeModalInc.ref}`, `Close Incident · ${closeModalInc.ref}`)}
          subtitle={t('Thibitisha boti iko salama na rekodi muhtasari wa ukaguzi', 'Confirm resolution and audit trail before closing')}
          onClose={() => setCloseModalInc(null)}
          maxWidth="max-w-md"
        >
          <div className="space-y-3">
            <Field label={t('Muhtasari wa Kufunga Tukio', 'Closure & Verification Notes')}>
              <textarea
                rows={3}
                value={closureNotes}
                onChange={e => setClosureNotes(e.target.value)}
                className="input-field"
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCloseModalInc(null)} className="btn-secondary">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  a.closeIncident(closeModalInc.id, closureNotes, 'At Sea')
                  setCloseModalInc(null)
                }}
                className="btn-primary bg-emerald-700 hover:bg-emerald-800"
              >
                <ShieldCheck size={15} /> {t('Thibitisha & Funga', 'Verify & Close')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
