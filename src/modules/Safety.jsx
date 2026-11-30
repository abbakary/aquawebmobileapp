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

  const isCaptainRole = me?.username === 'captain' || mode === 'captain'
  const [subView, setSubView] = useState(isCaptainRole ? 'captain' : 'control')

  useEffect(() => {
    if (mode === 'captain') {
      setSubView('captain')
    }
  }, [mode])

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
  const [filterStatus, setFilterStatus] = useState('active') // 'active' | 'closed' | 'all'
  const [showMap, setShowMap] = useState(true)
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
  const [captainBoatId, setCaptainBoatId] = useState(() => {
    try {
      return sessionStorage.getItem('ft_captain_boat') || boats.find(b => b.code === 'MT-006')?.id || boats[0]?.id || ''
    } catch {
      return boats[0]?.id || ''
    }
  })
  const [voiceOn, setVoiceOn] = useState(true)
  const [captainBusy, setCaptainBusy] = useState('')
  const [captainBanner, setCaptainBanner] = useState(null)
  const [sosConfirmOpen, setSosConfirmOpen] = useState(false)

  useEffect(() => {
    try {
      const target = sessionStorage.getItem('ft_captain_boat')
      if (target && boats.some(b => b.id === target)) {
        setCaptainBoatId(target)
        sessionStorage.removeItem('ft_captain_boat')
      }
    } catch {}
  }, [boats])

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
  const captainBoat = boats.find(b => b.id === captainBoatId) || boats[0]
  const captainTrip = captainBoat ? getActiveBoatTrip(s, captainBoat.id) : null
  const captainLatestLoc = captainBoat ? getLatestBoatLocation(s, captainBoat.id) : null
  const effectivelyOffline = demoOffline || !isOnline

  const handleCaptainSafeCheckIn = async () => {
    if (!captainBoat) return
    setCaptainBusy('safe')
    const gps = await captureBestGps(captainBoat, captainLatestLoc)
    const res = await a.reportSafetyIncident({
      boatId: captainBoat.id,
      type: 'safe_checkin',
      severity: 'Info',
      reporterName: captainBoat.captain || me?.name,
      areaName: captainLatestLoc?.areaName || `${captainBoat.landingSite} Sector`,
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
      detail: `${captainBoat.code} · GPS (${gps.lat}, ${gps.lng} · ±${gps.accuracyM}m)`,
    })
  }

  const handleCaptainSendLocation = async () => {
    if (!captainBoat) return
    setCaptainBusy('loc')
    const gps = await captureBestGps(captainBoat, captainLatestLoc)
    const res = await a.reportLocation({
      boatId: captainBoat.id,
      boatCode: captainBoat.code,
      tripId: captainTrip?.id || null,
      lat: gps.lat,
      lng: gps.lng,
      accuracyM: gps.accuracyM,
      source: gps.source,
      capturedAt: gps.capturedAt,
      areaName: captainLatestLoc?.areaName || `${captainBoat.landingSite} Sector`,
      speedKnots: captainBoat.status === 'At Sea' ? 6.4 : 0,
      note: 'Manual Captain GPS Ping (Tuma eneo langu)',
    })
    setCaptainBusy('')
    const localSaved = Boolean(res?.offlineQueued || effectivelyOffline)
    speakSwahili('Eneo lako la GPS limetumwa.', voiceOn)
    setCaptainBanner({
      tone: localSaved ? 'amber' : 'blue',
      title: localSaved ? t('Eneo Limehifadhiwa Kwenye Simu', 'Location Saved Locally') : t('Eneo Limetumwa Mubashara', 'Live GPS Position Sent'),
      detail: `${gps.lat}, ${gps.lng} · ±${gps.accuracyM}m (${gps.source})`,
    })
  }

  const handleCaptainEmergencySos = async () => {
    if (!captainBoat) return
    setSosConfirmOpen(false)
    setCaptainBusy('sos')
    const gps = await captureBestGps(captainBoat, captainLatestLoc)
    const res = await a.reportSafetyIncident({
      boatId: captainBoat.id,
      type: 'sos',
      severity: 'Critical',
      reporterName: captainBoat.captain || me?.name,
      areaName: captainLatestLoc?.areaName || `${captainBoat.landingSite} Open Lake`,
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
      detail: `${captainBoat.code} · ${gps.lat}, ${gps.lng} · ±${gps.accuracyM}m`,
    })
  }

  // Captain's recent events for selected boat
  const captainHistory = useMemo(() => {
    if (!captainBoat) return []
    const incs = incidents
      .filter(i => i.boatId === captainBoat.id)
      .map(i => ({
        id: i.id,
        kind: 'incident',
        ref: i.ref,
        title: t(...(INCIDENT_TYPE_LABELS[i.type] || [i.type, i.type])),
        at: i.capturedAt,
        syncState: i.syncState || (i.offlinePending ? 'Saved Locally' : 'Delivered'),
        acknowledgedBy: i.acknowledgedBy,
        status: i.status,
        lat: i.lat,
        lng: i.lng,
      }))
    const locs = locationReports
      .filter(l => l.boatId === captainBoat.id && !(l.note || '').startsWith('Linked to INC-'))
      .map(l => ({
        id: l.id,
        kind: 'gps',
        ref: 'GPS Ping',
        title: l.areaName || 'GPS Position Update',
        at: l.capturedAt,
        syncState: l.syncState || (l.offlinePending ? 'Saved Locally' : 'Delivered'),
        status: l.source,
        lat: l.lat,
        lng: l.lng,
      }))
    return [...incs, ...locs]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 6)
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
      {/* Header Switcher Bar: Control Room <-> Captain Mobile Console */}
      <div className="panel p-3.5 bg-gradient-to-r from-[#042242] via-[#052d56] to-[#0b3a8c] text-white border-0 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-200 block">
              {t('USALAMA WA ZIWA & MSAADA WA HARAKA', 'MARINE SAFETY & ASSISTANCE DISPATCH')}
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white m-0 mt-0.5">
              {subView === 'captain'
                ? t('Kituo cha Nahodha (Simu ya Mkononi)', 'Captain Mobile Safety Console')
                : t('Chumba cha Udhibiti wa Usalama na Dharura', 'Safety & Assistance Control Room')}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switch between Manager Control Room and Captain Mobile Screen */}
            <div className="inline-flex rounded-xl bg-white/10 p-1 border border-white/15">
              <button
                type="button"
                onClick={() => setSubView('control')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  subView === 'control' ? 'bg-white text-[#042242] shadow-sm' : 'text-sky-100 hover:bg-white/10'
                }`}
              >
                <ShieldAlert size={14} />
                <span>{t('Udhibiti (Meneja)', 'Control Room')}</span>
                {openIncidents.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono tabular-nums">
                    {openIncidents.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSubView('captain')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  subView === 'captain' ? 'bg-[#18b8b2] text-[#042242] shadow-sm' : 'text-sky-100 hover:bg-white/10'
                }`}
              >
                <Compass size={14} />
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
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#042242] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus size={15} /> {t('Ripoti Tukio', 'Log Incident')}
              </button>
            )}
          </div>
        </div>
      </div>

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
                selectedBoatId={activeIncident?.boatId}
                compact
                onSelectBoat={idOrBoat => {
                  const bId = typeof idOrBoat === 'string' ? idOrBoat : idOrBoat?.id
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

          {/* Main Split Workspace: Left = Incident Queue, Right = Incident Lifecycle Command */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Queue */}
            <div className="lg:col-span-5 panel p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900 m-0">
                  {t('Foleni ya Matukio', 'Incident Queue')}
                </h3>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                  {[
                    { id: 'active', label: t('Wazi', 'Active') },
                    { id: 'closed', label: t('Zilizofungwa', 'Closed') },
                    { id: 'all', label: t('Zote', 'All') },
                  ].map(fTab => (
                    <button
                      key={fTab.id}
                      type="button"
                      onClick={() => setFilterStatus(fTab.id)}
                      className={`px-2.5 py-1 rounded-md transition ${
                        filterStatus === fTab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                      }`}
                    >
                      {fTab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
                {filteredIncidents.map(inc => {
                  const b = boats.find(x => x.id === inc.boatId)
                  const selected = activeIncident?.id === inc.id
                  const fr = getLocationFreshness(inc.capturedAt, inc.locationSource === 'None' ? 'None' : 'Strong')
                  const typePair = INCIDENT_TYPE_LABELS[inc.type] || [inc.type, inc.type]
                  return (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => setSelectedIncidentId(inc.id)}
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
                          <b className="text-sm text-slate-900 block mt-1 truncate">
                            {b?.code || b?.regNo || inc.boatId} · {t(typePair[0], typePair[1])}
                          </b>
                          <span className="text-[11px] text-slate-500 block truncate">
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

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {incBoat && (
                        <button
                          type="button"
                          onClick={() => openBoatProfile(incBoat.id, 'location')}
                          className="btn-secondary text-xs py-1.5 px-3"
                        >
                          <ExternalLink size={13} /> {t('Wasifu wa Boti', 'Boat Profile')}
                        </button>
                      )}
                      {incBoat?.captainPhone && (
                        <a
                          href={`tel:${incBoat.captainPhone.replace(/\s+/g, '')}`}
                          className="btn-secondary text-xs py-1.5 px-3 no-underline"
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

                      <div className="flex flex-wrap items-center gap-2">
                        {activeIncident.status === 'Reported' && (
                          <button
                            type="button"
                            onClick={() => a.acknowledgeIncident(activeIncident.id, me?.name)}
                            className="btn-primary text-xs py-2 px-3 bg-blue-700 hover:bg-blue-800"
                          >
                            <CheckCircle2 size={14} /> {t('Thibitisha Kupokea', 'Acknowledge')}
                          </button>
                        )}

                        {!incAssistance && (
                          <button
                            type="button"
                            onClick={() => setDispatchModalInc(activeIncident)}
                            className="btn-accent text-xs py-2 px-3"
                          >
                            <LifeBuoy size={14} /> {t('Tuma Boti ya Msaada', 'Dispatch Assistance')}
                          </button>
                        )}

                        {incAssistance && incAssistance.status === 'Dispatched' && (
                          <button
                            type="button"
                            onClick={() => a.updateAssistanceProgress(incAssistance.id, 'Arrived', 'Support vessel arrived alongside')}
                            className="btn-primary text-xs py-2 px-3 bg-indigo-700 hover:bg-indigo-800"
                          >
                            <Ship size={14} /> {t('Boti Imefika', 'Mark Arrived')}
                          </button>
                        )}

                        {incAssistance && incAssistance.status === 'Arrived' && (
                          <button
                            type="button"
                            onClick={() => a.updateAssistanceProgress(incAssistance.id, 'Completed', 'Field assistance completed')}
                            className="btn-primary text-xs py-2 px-3 bg-emerald-600 hover:bg-emerald-700"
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
                          className="btn-secondary text-xs py-2 px-3 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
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
                          className="btn-secondary text-xs py-2 px-3"
                        >
                          <Wrench size={14} /> {t('Fungua Kazi ya Matengenezo', 'Log Work Order')}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setClosureNotes('Assistance completed, vessel fuel & safety verified.')
                            setCloseModalInc(activeIncident)
                          }}
                          className="btn-primary text-xs py-2 px-3 bg-emerald-700 hover:bg-emerald-800"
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
      {/* VIEW 2: CAPTAIN MOBILE EXPERIENCE (Ultra-Simple 5-Button Safety App)   */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {subView === 'captain' && (
        <div className="max-w-lg mx-auto w-full space-y-3.5 pb-6">
          {/* Boat & Auto-Detected Trip Context Card */}
          <div className="panel p-4 space-y-3 bg-white border-slate-200 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#052d56] text-white flex items-center justify-center shrink-0">
                  <Ship size={22} />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    {t('Boti Yako ya Sasa', 'Active Vessel')}
                  </span>
                  <select
                    value={captainBoat?.id || ''}
                    onChange={e => setCaptainBoatId(e.target.value)}
                    className="font-extrabold text-sm text-slate-900 bg-transparent border-0 p-0 focus:outline-none cursor-pointer max-w-full"
                  >
                    {boats.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.code || b.regNo} · {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Badge variant={captainBoat?.status === 'Assistance Needed' ? 'red' : captainBoat?.status === 'At Sea' ? 'blue' : 'green'}>
                {captainBoat?.status || 'Docked'}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-200">
              <div>
                <span className="text-[10px] text-slate-400 block">{t('Nahodha', 'Captain')}</span>
                <b className="text-slate-900 block truncate">{captainBoat?.captain || me?.name}</b>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">{t('Safari Hai', 'Active Trip')}</span>
                <b className="font-mono text-slate-900 block truncate">{captainTrip?.tripNo || t('Bandarini', 'In Port')}</b>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">{t('Mafuta / Crew', 'Fuel / Crew')}</span>
                <b className="font-mono text-slate-900 block truncate">
                  {captainBoat?.estimatedFuelL ?? 0}L · {(captainBoat?.crewMembers?.length || captainTrip?.crewCount || 4)}
                </b>
              </div>
            </div>

            {/* Demo Network Simulator & Swahili Voice Guidance Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
              <button
                type="button"
                onClick={() => setVoiceOn(v => !v)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1.5 border transition ${
                  voiceOn ? 'bg-blue-50 border-blue-200 text-blue-900' : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                {voiceOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>{voiceOn ? t('Sauti ya Kiswahili: ON', 'Swahili Voice: ON') : t('Sauti: OFF', 'Voice: OFF')}</span>
              </button>

              {isDemo && (
                <button
                  type="button"
                  onClick={() => setDemoOffline(v => !v)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1.5 border transition ${
                    demoOffline
                      ? 'bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  {demoOffline ? <WifiOff size={14} /> : <Wifi size={14} />}
                  <span>{demoOffline ? t('Jaribu Offline: ON', 'Sim Offline: ON') : t('Mtandao: Hai', 'Network: Online')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Offline Queue / Sync Now + SMS Fallback */}
          {(effectivelyOffline || pendingSyncCount > 0) && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold">
                  <WifiOff size={16} className="text-amber-700 shrink-0" />
                  <span>
                    {effectivelyOffline
                      ? t('Hakuna Intaneti — Taarifa Zitahifadhiwa Kwenye Simu', 'Weak / No Internet — Saving Reports Locally')
                      : t(`Taarifa ${pendingSyncCount} Zinangoja Kutumwa`, `${pendingSyncCount} Queued Reports Ready to Sync`)}
                  </span>
                </div>
                {!effectivelyOffline && pendingSyncCount > 0 && (
                  <button
                    type="button"
                    onClick={() => syncNow()}
                    disabled={syncing}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} /> {t('Tuma Sasa', 'Sync Now')}
                  </button>
                )}
              </div>
              <div className="p-2 rounded-lg bg-white/80 border border-amber-200/80 font-mono text-[11px] text-slate-700 flex items-center justify-between gap-2">
                <span className="truncate">
                  SMS: {captainBoat?.code} | {captainLatestLoc ? `${captainLatestLoc.lat.toFixed(3)},${captainLatestLoc.lng.toFixed(3)}` : '-2.418,32.725'} | HELP
                </span>
                <a
                  href={`sms:+255754301100?body=${encodeURIComponent(`${captainBoat?.code || 'MT-006'} ${captainLatestLoc?.lat || -2.418},${captainLatestLoc?.lng || 32.725} NEED HELP`)}`}
                  className="text-blue-800 font-sans font-bold whitespace-nowrap flex items-center gap-1 no-underline"
                >
                  <MessageSquare size={12} /> SMS
                </a>
              </div>
            </div>
          )}

          {/* Live Confirmation Feedback Banner */}
          {captainBanner && (
            <div
              className={`p-3.5 rounded-2xl border text-xs animate-fade-slide ${
                captainBanner.tone === 'rose'
                  ? 'bg-rose-50 border-rose-300 text-rose-950'
                  : captainBanner.tone === 'amber'
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-950'
              }`}
            >
              <b className="block text-sm">{captainBanner.title}</b>
              <span className="block mt-0.5 font-mono text-[11px] opacity-85">{captainBanner.detail}</span>
            </div>
          )}

          {/* 5 ULTRA-SIMPLE TACTILE CAPTAIN ACTION BUTTONS */}
          <div className="grid grid-cols-1 gap-2.5">
            {/* 1. Safe Check-in */}
            <button
              type="button"
              disabled={Boolean(captainBusy)}
              onClick={handleCaptainSafeCheckIn}
              className="min-h-[70px] w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white px-5 py-3.5 flex items-center justify-between shadow-sm transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3.5 text-left">
                <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={24} />
                </div>
                <div>
                  <b className="text-base font-extrabold block leading-tight">Tuko salama</b>
                  <span className="text-xs text-emerald-100 block mt-0.5">
                    {t('Tuma uthibitisho wa usalama na GPS', 'Send Safe Check-in + GPS')}
                  </span>
                </div>
              </div>
              <ChevronRight size={20} className="text-emerald-100 shrink-0" />
            </button>

            {/* 2. Low Fuel */}
            <button
              type="button"
              disabled={Boolean(captainBusy)}
              onClick={() => {
                speakSwahili('Chagua kiasi cha mafuta kilichobaki kisha tuma.', voiceOn)
                setReportDefaultBoat(captainBoat?.id || '')
                setReportDefaultType('low_fuel')
                setReportModal(true)
              }}
              className="min-h-[70px] w-full rounded-2xl bg-amber-500 hover:bg-amber-600 active:scale-[0.99] text-[#042242] px-5 py-3.5 flex items-center justify-between shadow-sm transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3.5 text-left">
                <div className="w-11 h-11 rounded-xl bg-[#042242]/12 flex items-center justify-center shrink-0">
                  <FuelIcon size={24} />
                </div>
                <div>
                  <b className="text-base font-extrabold block leading-tight">Mafuta yanaisha</b>
                  <span className="text-xs text-[#042242]/80 font-semibold block mt-0.5">
                    {t('Omba mafuta ya dharura haraka', 'Report Low Fuel + Request Resupply')}
                  </span>
                </div>
              </div>
              <ChevronRight size={20} className="shrink-0" />
            </button>

            {/* 3. Boat Breakdown */}
            <button
              type="button"
              disabled={Boolean(captainBusy)}
              onClick={() => {
                speakSwahili('Eleza hitilafu ya boti kisha tuma taarifa.', voiceOn)
                setReportDefaultBoat(captainBoat?.id || '')
                setReportDefaultType('breakdown')
                setReportModal(true)
              }}
              className="min-h-[70px] w-full rounded-2xl bg-orange-600 hover:bg-orange-700 active:scale-[0.99] text-white px-5 py-3.5 flex items-center justify-between shadow-sm transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3.5 text-left">
                <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <Wrench size={24} />
                </div>
                <div>
                  <b className="text-base font-extrabold block leading-tight">Boti imeharibika</b>
                  <span className="text-xs text-orange-100 block mt-0.5">
                    {t('Ripoti tatizo la injini au boti', 'Report Engine / Boat Breakdown')}
                  </span>
                </div>
              </div>
              <ChevronRight size={20} className="text-orange-100 shrink-0" />
            </button>

            {/* 4. Emergency SOS */}
            <button
              type="button"
              disabled={Boolean(captainBusy)}
              onClick={() => setSosConfirmOpen(true)}
              className="sos-pulse-btn min-h-[76px] w-full rounded-2xl bg-rose-600 hover:bg-rose-700 active:scale-[0.99] text-white px-5 py-3.5 flex items-center justify-between shadow-md transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3.5 text-left">
                <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <ShieldAlert size={26} />
                </div>
                <div>
                  <b className="text-lg font-black tracking-tight block leading-tight">Dharura SOS</b>
                  <span className="text-xs text-rose-100 block mt-0.5">
                    {t('Tahadhari ya haraka kwa kituo na boti za uokoaji', 'Immediate Critical Distress Alert + GPS')}
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-white text-rose-700 text-xs font-black shrink-0">SOS</span>
            </button>

            {/* 5. Send My Location */}
            <button
              type="button"
              disabled={Boolean(captainBusy)}
              onClick={handleCaptainSendLocation}
              className="min-h-[68px] w-full rounded-2xl bg-[#052d56] hover:bg-[#042242] active:scale-[0.99] text-white px-5 py-3.5 flex items-center justify-between shadow-sm transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3.5 text-left">
                <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Navigation size={23} />
                </div>
                <div>
                  <b className="text-base font-extrabold block leading-tight">Tuma eneo langu</b>
                  <span className="text-xs text-sky-200 block mt-0.5">
                    {t('Tuma alama ya GPS ya sasa kwenye ramani', 'Send Current GPS Location Pin')}
                  </span>
                </div>
              </div>
              <MapPin size={20} className="text-[#18b8b2] shrink-0" />
            </button>
          </div>

          {/* Distinct Delivery Status Timeline for Captain */}
          <div className="panel p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 m-0">
                {t('Ripoti Zilizotumwa Hivi Karibuni', 'Recent Sent Reports & Status')}
              </h3>
              <span className="text-[11px] font-semibold text-slate-400">{captainBoat?.code}</span>
            </div>

            <div className="space-y-2">
              {captainHistory.map(item => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold text-slate-500">{item.ref}</span>
                      <b className="text-slate-900 truncate">{item.title}</b>
                    </div>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      {fmtT(item.at)}
                      {item.lat != null && ` · ${Number(item.lat).toFixed(3)}, ${Number(item.lng).toFixed(3)}`}
                      {item.acknowledgedBy && ` · ${t('Imepokelewa na', 'Ack by')} ${item.acknowledgedBy}`}
                    </span>
                  </div>
                  <Badge
                    variant={
                      item.syncState === 'Acknowledged'
                        ? 'green'
                        : item.syncState === 'Delivered' || item.syncState === 'Sent'
                          ? 'blue'
                          : 'amber'
                    }
                  >
                    {item.syncState}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── SHARED AUTHORITATIVE MODALS ───────────────────────────────────── */}
      <SafetyIncidentModal
        open={reportModal}
        onClose={() => setReportModal(false)}
        defaultBoatId={reportDefaultBoat}
        defaultType={reportDefaultType}
        onSuccess={res => {
          if (res?.incident?.id) setSelectedIncidentId(res.incident.id)
          if (subView === 'captain') {
            const localSaved = Boolean(res?.offlineQueued || effectivelyOffline)
            speakSwahili('Taarifa yako imetumwa.', voiceOn)
            setCaptainBanner({
              tone: localSaved ? 'amber' : 'blue',
              title: localSaved ? t('Ripoti Imehifadhiwa Kwenye Simu', 'Report Saved Locally (Queued)') : t(`Ripoti Imepokelewa (${res?.incident?.ref || ''})`, `Incident Logged (${res?.incident?.ref || ''})`),
              detail: res?.incident?.areaName || captainBoat?.code || '',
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
          title={t('Thibitisha Dharura SOS', 'Confirm Emergency SOS Alert')}
          subtitle={`${captainBoat?.code} · ${captainBoat?.name}`}
          onClose={() => setSosConfirmOpen(false)}
          maxWidth="max-w-sm"
        >
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
              {t(
                'Kitufe hiki kitatuma tahadhari ya juu kabisa (CRITICAL SOS) pamoja na alama ya GPS kwa meneja na boti za uokoaji.',
                'This triggers an immediate CRITICAL SOS distress alert with your live GPS location to the control room and rescue vessels.'
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSosConfirmOpen(false)} className="btn-secondary">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleCaptainEmergencySos}
                className="btn-primary bg-rose-600 hover:bg-rose-700 font-extrabold"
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
