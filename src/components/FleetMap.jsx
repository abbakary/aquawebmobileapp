import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  AdvancedMarkerAnchorPoint,
  Circle,
  Map as GoogleMap,
  Polyline,
  useApiLoadingStatus,
  useMap
} from '@vis.gl/react-google-maps'
import {
  Navigation,
  Anchor,
  AlertTriangle,
  WifiOff,
  ZoomIn,
  ZoomOut,
  LocateFixed,
  Route,
  Phone,
  Ship,
  ShieldAlert,
  ExternalLink,
  Radio,
  ChevronUp,
  ChevronDown,
  Layers,
  Maximize2,
  Compass,
  Crosshair
} from 'lucide-react'
import {
  useS,
  getLatestBoatLocation,
  getBoatLocationHistory,
  getLocationFreshness,
  getActiveBoatTrip,
  getOpenBoatIncidents
} from '../store'

const GOOGLE_MAPS_API_KEY =
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
  (typeof __GOOGLE_MAPS_API_KEY__ !== 'undefined' ? __GOOGLE_MAPS_API_KEY__ : '') ||
  ''

const LAKE_VICTORIA_CENTER = { lat: -2.06, lng: 32.84 }

const LANDING_PORTS = [
  { id: 'port_kirumba', name: 'Kirumba Mwaloni (HQ)', match: ['kirumba', 'mwanza'], lat: -2.512, lng: 32.898, primary: true },
  { id: 'port_nansio', name: 'Ukerewe · Nansio', match: ['ukerewe', 'nansio'], lat: -2.118, lng: 33.048 },
  { id: 'port_musoma', name: 'Musoma · Mwigobero', match: ['musoma', 'mwigobero'], lat: -1.505, lng: 33.802 },
  { id: 'port_kemondo', name: 'Bukoba · Kemondo', match: ['bukoba', 'kemondo'], lat: -1.495, lng: 31.795 },
  { id: 'port_rubondo', name: 'Rubondo Island', match: ['rubondo'], lat: -2.312, lng: 31.862 },
  { id: 'port_kome', name: 'Kome Island', match: ['kome'], lat: -2.365, lng: 32.495 },
]

function toRad(deg) {
  return (deg * Math.PI) / 180
}

function toDeg(rad) {
  return (rad * 180) / Math.PI
}

function haversineKm(a, b) {
  if (!a || !b) return null
  const R = 6371
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

function compassBearing(from, to) {
  if (!from || !to) return null
  const lat1 = toRad(from.lat)
  const lat2 = toRad(to.lat)
  const dLng = toRad(to.lng - from.lng)
  const y = Math.sin(dLng) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng)
  const deg = (toDeg(Math.atan2(y, x)) + 360) % 360
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  const cardinal = dirs[Math.round(deg / 45) % 8]
  return { deg: Math.round(deg), cardinal }
}

function findHomePort(boat, latestLoc) {
  const site = (boat?.landingSite || '').toLowerCase()
  const matched = LANDING_PORTS.find(p => p.match.some(m => site.includes(m)))
  if (matched) return matched
  if (!latestLoc) return LANDING_PORTS[0]
  return LANDING_PORTS.reduce((best, p) => {
    const d = haversineKm(p, latestLoc) ?? 9999
    const bestD = haversineKm(best, latestLoc) ?? 9999
    return d < bestD ? p : best
  }, LANDING_PORTS[0])
}

function CameraController({
  focusPos,
  focusTrigger,
  fitTrigger,
  allPositions,
  zoomDeltaTrigger,
  zoomDelta,
  followMode,
}) {
  const map = useMap()

  useEffect(() => {
    if (!map || !focusPos || !followMode) return
    map.panTo(focusPos)
    const currentZoom = map.getZoom() ?? 8
    if (currentZoom < 11) {
      map.setZoom(12)
    }
  }, [map, focusPos, focusTrigger, followMode])

  useEffect(() => {
    if (!map || fitTrigger === 0 || !allPositions.length || !window.google?.maps?.LatLngBounds) return
    const bounds = new window.google.maps.LatLngBounds()
    allPositions.forEach(pt => bounds.extend(pt))
    map.fitBounds(bounds, { top: 48, right: 48, bottom: 76, left: 48 })
  }, [map, fitTrigger, allPositions])

  useEffect(() => {
    if (!map || zoomDeltaTrigger === 0) return
    const current = map.getZoom() ?? 9
    map.setZoom(Math.max(6, Math.min(18, current + zoomDelta)))
  }, [map, zoomDeltaTrigger, zoomDelta])

  return null
}

function MapLoadingOverlay({ t }) {
  const status = useApiLoadingStatus()
  if (status === APILoadingStatus.LOADED) return null
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="absolute inset-0 z-20 bg-slate-900/90 text-white flex flex-col items-center justify-center p-4 text-center gap-2">
        <WifiOff size={22} className="text-amber-400" />
        <p className="text-xs font-bold m-0">
          {t('Imeshindwa kupakia Google Maps kwa sasa.', 'Unable to load Google Maps tiles right now.')}
        </p>
        <p className="text-[11px] text-slate-300 m-0 max-w-xs">
          {t('Tumia orodha ya boti na viunganishi vya moja kwa moja vilivyo chini.', 'Use the vessel telemetry drawer and quick-pick bar below.')}
        </p>
      </div>
    )
  }
  return (
    <div className="absolute inset-0 z-10 bg-slate-900/60 backdrop-blur-[1px] text-white flex items-center justify-center text-xs font-semibold">
      {t('Inapakia ramani halisi ya Ziwa Victoria...', 'Loading live Lake Victoria map...')}
    </div>
  )
}

export default function FleetMap({
  selectedBoatId,
  onSelectBoat,
  onOpenBoatProfile,
  onDispatchAssistance,
  onReportIncident,
  compact = false,
  layout = 'split',
  stickyCompactMobile = false,
}) {
  const { s, t, lang, isOnline, demoOffline } = useS()
  const [filter, setFilter] = useState('all') // 'all' | 'alerts' | 'sea' | 'support'
  const [showTrails, setShowTrails] = useState(true)
  const [mapType, setMapType] = useState('hybrid') // 'roadmap' | 'hybrid'
  const [followMode, setFollowMode] = useState(true)
  const [hoverBoatId, setHoverBoatId] = useState(null)
  const [mobileExpanded, setMobileExpanded] = useState(false)
  const [focusTrigger, setFocusTrigger] = useState(0)
  const [fitTrigger, setFitTrigger] = useState(0)
  const [zoomState, setZoomState] = useState({ trigger: 0, delta: 0 })
  const [userPos, setUserPos] = useState(null)
  const [locatingUser, setLocatingUser] = useState(false)
  const [geoMessage, setGeoMessage] = useState('')

  const boats = s?.boats || []
  const canRenderGoogleMaps = Boolean(GOOGLE_MAPS_API_KEY) && isOnline && !demoOffline

  const enrichedBoats = useMemo(() => {
    const base = boats.map(b => {
      const latestLoc = getLatestBoatLocation(s, b.id)
      const history = getBoatLocationHistory(s, b.id)
      const freshness = getLocationFreshness(latestLoc?.capturedAt, latestLoc?.signalQuality)
      const activeTrip = getActiveBoatTrip(s, b.id)
      const openIncidents = getOpenBoatIncidents(s, b.id)
      const hasAlert = openIncidents.length > 0 || b.status === 'Assistance Needed'
      const fallbackPort = findHomePort(b, null)
      const coords = latestLoc
        ? { lat: Number(latestLoc.lat), lng: Number(latestLoc.lng) }
        : { lat: fallbackPort.lat, lng: fallbackPort.lng }
      return {
        boat: b,
        latestLoc,
        history,
        freshness,
        activeTrip,
        openIncidents,
        hasAlert,
        coords,
      }
    })
    // Sort descending by latitude so southern markers sit neatly above northern ones
    return base
      .sort((a, b) => b.coords.lat - a.coords.lat)
      .map((item, idx) => ({ ...item, baseZIndex: 10 + idx }))
  }, [boats, s])

  const filtered = useMemo(() => {
    return enrichedBoats.filter(item => {
      if (filter === 'alerts') return item.hasAlert || item.freshness.state === 'stale'
      if (filter === 'sea') return item.boat.status === 'At Sea' || item.boat.status === 'Assistance Needed'
      if (filter === 'support') return item.boat.status === 'Support Dispatch' || item.boat.code === 'MT-002'
      return true
    })
  }, [enrichedBoats, filter])

  const activeSelection = useMemo(() => {
    return (
      enrichedBoats.find(item => item.boat.id === selectedBoatId) ||
      enrichedBoats.find(item => item.hasAlert) ||
      enrichedBoats[0] ||
      null
    )
  }, [enrichedBoats, selectedBoatId])

  const stateColors = {
    live: { fill: '#10b981', ring: 'border-emerald-400', text: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
    recent: { fill: '#0284c7', ring: 'border-sky-400', text: 'text-sky-700', bg: 'bg-sky-50 border-sky-200' },
    stale: { fill: '#f59e0b', ring: 'border-amber-400', text: 'text-amber-800', bg: 'bg-amber-50 border-amber-200' },
    unavailable: { fill: '#64748b', ring: 'border-slate-400', text: 'text-slate-600', bg: 'bg-slate-100 border-slate-300' },
  }

  const originInfo = useMemo(() => {
    if (!activeSelection) return null
    if (userPos) {
      return {
        label: t('Eneo Lako', 'Your GPS'),
        coords: userPos,
        isUser: true,
      }
    }
    const port = findHomePort(activeSelection.boat, activeSelection.latestLoc)
    return {
      label: port.name.split('·')[0].trim(),
      coords: { lat: port.lat, lng: port.lng },
      isUser: false,
    }
  }, [activeSelection, userPos, t])

  const trackingMetrics = useMemo(() => {
    if (!activeSelection || !originInfo) return null
    const km = haversineKm(originInfo.coords, activeSelection.coords)
    const bearing = compassBearing(originInfo.coords, activeSelection.coords)
    const etaMin = km != null ? Math.max(1, Math.round((km / 32) * 60)) : null // ~17 knots patrol/rescue boat speed
    return { km, bearing, etaMin }
  }, [activeSelection, originInfo])

  const prevTargetKeyRef = useRef('')
  useEffect(() => {
    if (!activeSelection?.boat?.id || !activeSelection?.coords) return
    const key = `${activeSelection.boat.id}:${activeSelection.coords.lat.toFixed(5)}:${activeSelection.coords.lng.toFixed(5)}`
    if (prevTargetKeyRef.current && prevTargetKeyRef.current !== key) {
      setFollowMode(true)
      setFocusTrigger(v => v + 1)
    }
    prevTargetKeyRef.current = key
  }, [activeSelection?.boat?.id, activeSelection?.coords?.lat, activeSelection?.coords?.lng])

  const focusBoat = useCallback(
    item => {
      if (onSelectBoat) onSelectBoat(item.boat.id)
      setFollowMode(true)
      setFocusTrigger(v => v + 1)
    },
    [onSelectBoat]
  )

  const handleLocateUser = () => {
    if (!navigator.geolocation) {
      setGeoMessage(t('Kivinjari hakina GPS.', 'Browser GPS unavailable.'))
      return
    }
    setLocatingUser(true)
    setGeoMessage('')
    navigator.geolocation.getCurrentPosition(
      pos => {
        setUserPos({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setLocatingUser(false)
        setFitTrigger(v => v + 1)
      },
      () => {
        setLocatingUser(false)
        setGeoMessage(t('Ruhusu GPS kuonyesha umbali kutoka kwako.', 'Enable location access to measure from you.'))
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  const allBoundsPoints = useMemo(() => {
    const pts = filtered.map(i => i.coords)
    if (userPos) pts.push(userPos)
    if (originInfo) pts.push(originInfo.coords)
    return pts
  }, [filtered, userPos, originInfo])

  const counts = {
    live: enrichedBoats.filter(i => i.freshness.state === 'live').length,
    stale: enrichedBoats.filter(i => i.freshness.state === 'stale' || i.freshness.state === 'unavailable').length,
    alerts: enrichedBoats.filter(i => i.hasAlert).length,
  }

  const externalDirectionsUrl = activeSelection
    ? `https://www.google.com/maps/dir/?api=1&destination=${activeSelection.coords.lat},${activeSelection.coords.lng}`
    : null

  const mapBoxHeightClass =
    layout === 'stacked'
      ? stickyCompactMobile
        ? mobileExpanded
          ? 'h-[280px] sm:h-[360px] lg:h-[clamp(270px,45dvh,400px)]'
          : 'h-[195px] sm:h-[250px] lg:h-[clamp(270px,45dvh,400px)]'
        : 'h-[280px] sm:h-[370px] lg:h-[clamp(280px,46dvh,420px)]'
      : compact
        ? 'h-[290px] sm:h-[380px]'
        : 'h-[320px] sm:h-[450px]'

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
      {/* Top Map Toolbar */}
      <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#052d56] text-white flex items-center justify-center shrink-0">
            <Navigation size={15} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 m-0 leading-tight break-words">
              {t('Ramani Mubashara · Ziwa Victoria', 'Live Lake Victoria Boat Finder')}
            </h3>
            <p className="text-[11px] text-slate-500 m-0 leading-snug break-words">
              {counts.live} {t('mubashara', 'live')} · {counts.alerts} {t('tahadhari', 'alerts')} · {counts.stale} {t('zamani/hafifu', 'stale/offline')}
            </p>
          </div>
        </div>

        {/* Filter & Map Mode Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: t('Zote', 'All') },
            { id: 'alerts', label: `${t('Tahadhari', 'Alerts')} (${counts.alerts})` },
            { id: 'sea', label: t('Ziwani', 'At Sea') },
            { id: 'support', label: t('Msaada', 'Support') },
          ].map(btn => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                filter === btn.id
                  ? 'bg-[#052d56] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {btn.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowTrails(v => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition ${
              showTrails
                ? 'bg-sky-50 text-sky-800 border border-sky-200'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
            title={t('Onyesha historia ya safari', 'Toggle GPS track history')}
          >
            <Route size={13} />
            <span className="hidden sm:inline">{t('Njia', 'Trails')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMapType(m => (m === 'hybrid' ? 'roadmap' : 'hybrid'))}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition ${
              mapType === 'hybrid'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
            title={t('Badili mwonekano wa Satelaiti / Ramani', 'Toggle Satellite / Road Map')}
          >
            <Layers size={13} />
            <span className="hidden sm:inline">
              {mapType === 'hybrid' ? t('Satelaiti', 'Satellite') : t('Ramani', 'Map')}
            </span>
          </button>
          {stickyCompactMobile && (
            <button
              type="button"
              onClick={() => setMobileExpanded(v => !v)}
              className="lg:hidden px-2 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 inline-flex items-center gap-1 whitespace-nowrap"
              title={mobileExpanded ? t('Fupisha ramani', 'Compact map') : t('Panua ramani', 'Expand map')}
            >
              {mobileExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>{mobileExpanded ? t('Fupisha', 'Compact') : t('Panua', 'Expand')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split or Stacked Layout: Real Google Map + Selected Vessel Drawer */}
      <div className={layout === 'stacked' ? 'flex flex-col' : `grid grid-cols-1 ${compact ? 'lg:grid-cols-12' : 'xl:grid-cols-12'}`}>
        {/* Interactive Google Map Canvas */}
        <div className={`${layout === 'stacked' ? 'w-full' : (compact ? 'lg:col-span-8' : 'xl:col-span-8')} relative bg-[#072646] overflow-hidden`}>
          <div className={`relative w-full transition-all duration-200 ${mapBoxHeightClass}`}>
            {canRenderGoogleMaps ? (
              <APIProvider
                apiKey={GOOGLE_MAPS_API_KEY}
                language={lang === 'sw' ? 'sw' : 'en'}
                region="TZ"
                libraries={['marker']}
              >
                <MapLoadingOverlay t={t} />
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  defaultCenter={LAKE_VICTORIA_CENTER}
                  defaultZoom={8}
                  mapTypeId={mapType}
                  gestureHandling="greedy"
                  disableDefaultUI={true}
                  clickableIcons={false}
                  style={{ width: '100%', height: '100%' }}
                  onDragstart={() => setFollowMode(false)}
                >
                  <CameraController
                    focusPos={activeSelection?.coords || null}
                    focusTrigger={focusTrigger}
                    fitTrigger={fitTrigger}
                    allPositions={allBoundsPoints}
                    zoomDeltaTrigger={zoomState.trigger}
                    zoomDelta={zoomState.delta}
                    followMode={followMode}
                  />

                  {/* Bolt-Style Guidance Line from Shore Port / User GPS -> Selected Boat */}
                  {activeSelection && originInfo && (
                    <Polyline
                      path={[originInfo.coords, activeSelection.coords]}
                      strokeColor={activeSelection.hasAlert ? '#f43f5e' : '#38bdf8'}
                      strokeOpacity={0.9}
                      strokeWeight={3}
                      geodesic={true}
                    />
                  )}

                  {/* Historical GPS Trails */}
                  {showTrails &&
                    filtered.map(item => {
                      if (item.history.length < 2) return null
                      const isSel = activeSelection?.boat.id === item.boat.id
                      const trailPath = item.history
                        .slice()
                        .reverse()
                        .map(h => ({ lat: Number(h.lat), lng: Number(h.lng) }))
                      return (
                        <Polyline
                          key={`trail_${item.boat.id}`}
                          path={trailPath}
                          strokeColor={item.hasAlert ? '#fbbf24' : isSel ? '#10b981' : '#94a3b8'}
                          strokeOpacity={isSel ? 0.95 : 0.45}
                          strokeWeight={isSel ? 3.5 : 2}
                          geodesic={true}
                        />
                      )
                    })}

                  {/* Selected Boat GPS Accuracy Halo */}
                  {activeSelection?.latestLoc && (
                    <Circle
                      center={activeSelection.coords}
                      radius={Math.max(350, (activeSelection.latestLoc.accuracyM || 30) * 6)}
                      strokeColor={activeSelection.hasAlert ? '#f43f5e' : '#10b981'}
                      strokeOpacity={0.55}
                      strokeWeight={1.5}
                      fillColor={activeSelection.hasAlert ? '#f43f5e' : '#10b981'}
                      fillOpacity={0.14}
                    />
                  )}

                  {/* Landing Ports & Harbors */}
                  {LANDING_PORTS.map(port => (
                    <AdvancedMarker
                      key={port.id}
                      position={{ lat: port.lat, lng: port.lng }}
                      anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
                      zIndex={4}
                      title={port.name}
                    >
                      <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-950/80 text-sky-100 border border-sky-300/40 shadow-md backdrop-blur-xs pointer-events-none">
                        <Anchor size={10} className="text-sky-300 shrink-0" />
                        <span className="text-[10px] font-bold whitespace-nowrap">
                          {port.name.split('·')[0].trim()}
                        </span>
                      </div>
                    </AdvancedMarker>
                  ))}

                  {/* User Live GPS Marker (if shared) */}
                  {userPos && (
                    <AdvancedMarker
                      position={userPos}
                      anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
                      zIndex={900}
                      title={t('Eneo Lako', 'Your GPS Location')}
                    >
                      <div className="relative flex items-center justify-center">
                        <span className="absolute w-7 h-7 rounded-full bg-blue-500/35 animate-ping" />
                        <span className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-lg" />
                      </div>
                    </AdvancedMarker>
                  )}

                  {/* Fisherman Vessel Advanced Markers (Bolt-style clear live pins) */}
                  {filtered.map(item => {
                    const { boat, coords, freshness, hasAlert, baseZIndex } = item
                    const isSel = activeSelection?.boat.id === boat.id
                    const isHover = hoverBoatId === boat.id
                    const palette = stateColors[freshness.state]
                    const pinBg = hasAlert ? '#e11d48' : palette.fill
                    const zIndex = isSel ? 1000 : isHover ? 999 : hasAlert ? 950 : baseZIndex

                    return (
                      <AdvancedMarker
                        key={boat.id}
                        position={coords}
                        anchorPoint={AdvancedMarkerAnchorPoint.BOTTOM}
                        zIndex={zIndex}
                        title={`${boat.code || boat.regNo} · ${boat.name}`}
                        onClick={() => focusBoat(item)}
                        onMouseEnter={() => setHoverBoatId(boat.id)}
                        onMouseLeave={() => setHoverBoatId(null)}
                      >
                        <div className="flex flex-col items-center cursor-pointer select-none group">
                          {/* Floating Boat Label Pill */}
                          <div
                            className={`mb-1 px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold font-mono shadow-lg border flex items-center gap-1 whitespace-nowrap transition-transform ${
                              isSel
                                ? 'bg-white text-[#052d56] border-[#052d56] scale-105'
                                : hasAlert
                                  ? 'bg-rose-600 text-white border-white/80'
                                  : 'bg-slate-950/90 text-white border-white/25 group-hover:scale-105'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                hasAlert
                                  ? 'bg-amber-300'
                                  : freshness.state === 'live'
                                    ? 'bg-emerald-400'
                                    : freshness.state === 'recent'
                                      ? 'bg-sky-400'
                                      : 'bg-amber-400'
                              }`}
                            />
                            <span>{boat.code || boat.regNo}</span>
                            {hasAlert && <span className="text-[9px] font-black tracking-tight">SOS</span>}
                          </div>

                          {/* Bolt-style Vessel Beacon Pin */}
                          <div className="relative flex items-center justify-center">
                            {(isSel || hasAlert || freshness.state === 'live') && (
                              <span
                                className={`absolute w-9 h-9 rounded-full animate-ping ${
                                  hasAlert ? 'bg-rose-500/45' : isSel ? 'bg-sky-400/45' : 'bg-emerald-400/35'
                                }`}
                              />
                            )}
                            <div
                              style={{ backgroundColor: pinBg }}
                              className={`relative w-8 h-8 rounded-full flex items-center justify-center text-white shadow-xl transition-transform ${
                                isSel
                                  ? 'ring-3 ring-white scale-110'
                                  : freshness.state === 'stale' || freshness.state === 'unavailable'
                                    ? 'border-2 border-dashed border-white'
                                    : 'border-2 border-white'
                              }`}
                            >
                              <Ship size={15} strokeWidth={2.3} />
                            </div>
                          </div>
                        </div>
                      </AdvancedMarker>
                    )
                  })}
                </GoogleMap>
              </APIProvider>
            ) : (
              /* Offline / Unconfigured Clean GPS Radar Fallback */
              <div className="w-full h-full bg-gradient-to-br from-[#062444] via-[#0a335c] to-[#051d36] text-white p-4 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center">
                      <WifiOff size={16} />
                    </div>
                    <div>
                      <b className="text-xs sm:text-sm block">
                        {!isOnline || demoOffline
                          ? t('Hali ya Nje ya Mtandao — GPS za Mwisho Zimehifadhiwa', 'Offline Mode — Cached Boat GPS Coordinates')
                          : t('Ramani ya Mtandaoni Haipatikani', 'Live Map Key Unavailable')}
                      </b>
                      <span className="text-[11px] text-sky-200/80 block">
                        {t('Chagua boti hapa chini kuona mwelekeo na kupiga simu nahodha.', 'Select any boat below to view coordinates, bearing, and call captain.')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 my-2 overflow-y-auto no-scrollbar">
                  {filtered.slice(0, 6).map(item => {
                    const isSel = activeSelection?.boat.id === item.boat.id
                    return (
                      <button
                        key={item.boat.id}
                        type="button"
                        onClick={() => focusBoat(item)}
                        className={`p-2 rounded-xl border text-left transition ${
                          isSel
                            ? 'bg-white text-slate-900 border-white'
                            : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[11px] font-extrabold">{item.boat.code}</span>
                          {item.hasAlert && <span className="text-[9px] font-bold px-1 rounded bg-rose-500 text-white">SOS</span>}
                        </div>
                        <div className={`text-[11px] font-semibold leading-snug break-words mt-0.5 ${isSel ? 'text-slate-700' : 'text-sky-100'}`}>
                          {item.boat.name}
                        </div>
                        <div className={`font-mono text-[10px] mt-0.5 ${isSel ? 'text-slate-500' : 'text-sky-200/75'}`}>
                          {item.coords.lat.toFixed(4)}, {item.coords.lng.toFixed(4)}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Bolt-Style Floating Map Action Controls (Top-Right) */}
            {canRenderGoogleMaps && (
              <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5 z-10">
                <button
                  type="button"
                  onClick={() => setZoomState(z => ({ trigger: z.trigger + 1, delta: 1 }))}
                  aria-label="Zoom in"
                  title={t('Kuza ramani', 'Zoom in')}
                  className="w-9 h-9 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-200 shadow-md flex items-center justify-center transition"
                >
                  <ZoomIn size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomState(z => ({ trigger: z.trigger + 1, delta: -1 }))}
                  aria-label="Zoom out"
                  title={t('Punguza ramani', 'Zoom out')}
                  className="w-9 h-9 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-200 shadow-md flex items-center justify-center transition"
                >
                  <ZoomOut size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFollowMode(true)
                    setFocusTrigger(v => v + 1)
                  }}
                  aria-label="Follow selected boat"
                  title={t('Fuata boti iliyochaguliwa', 'Center & follow boat')}
                  className={`w-9 h-9 rounded-xl border shadow-md flex items-center justify-center transition ${
                    followMode
                      ? 'bg-[#052d56] text-white border-[#052d56]'
                      : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
                  }`}
                >
                  <Crosshair size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFollowMode(false)
                    setFitTrigger(v => v + 1)
                  }}
                  aria-label="Fit all boats"
                  title={t('Onyesha boti zote', 'Fit all boats')}
                  className="w-9 h-9 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-200 shadow-md flex items-center justify-center transition"
                >
                  <Maximize2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={handleLocateUser}
                  aria-label="Use my location"
                  title={t('Pima umbali kutoka hapa nilipo', 'Distance from my GPS')}
                  className={`w-9 h-9 rounded-xl border shadow-md flex items-center justify-center transition ${
                    userPos
                      ? 'bg-blue-600 text-white border-blue-700'
                      : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
                  }`}
                >
                  <LocateFixed size={15} className={locatingUser ? 'animate-spin' : ''} />
                </button>
              </div>
            )}

            {/* Bolt-Style Floating "Find Boat" Tracking Card (Bottom-Left) */}
            {activeSelection && (
              <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto sm:max-w-[360px] z-10 bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-2xl px-3 py-2.5 shadow-xl flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        activeSelection.hasAlert
                          ? 'bg-rose-500 animate-pulse'
                          : activeSelection.freshness.state === 'live'
                            ? 'bg-emerald-500'
                            : 'bg-amber-500'
                      }`}
                    />
                    <span className="font-mono text-[11px] font-extrabold text-[#052d56]">
                      {activeSelection.boat.code}
                    </span>
                    <span className="text-xs font-bold text-slate-900 leading-tight break-words">
                      {activeSelection.boat.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 mt-0.5">
                    {originInfo && trackingMetrics?.km != null && (
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                        <Compass size={11} className="text-sky-600 shrink-0" />
                        {originInfo.label} →{' '}
                        <b className="font-mono text-slate-900">{trackingMetrics.km.toFixed(1)} km</b>
                        {trackingMetrics.bearing && (
                          <span className="text-slate-500">
                            ({trackingMetrics.bearing.cardinal} · ~{trackingMetrics.etaMin}m)
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                  {geoMessage && <span className="text-[10px] text-amber-700 block mt-0.5">{geoMessage}</span>}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canRenderGoogleMaps && (
                    <button
                      type="button"
                      onClick={() => {
                        setFollowMode(true)
                        setFocusTrigger(v => v + 1)
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-[#052d56] hover:bg-[#0b3a8c] text-white text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer border-0"
                    >
                      <Crosshair size={12} />
                      {t('Fuata', 'Find')}
                    </button>
                  )}
                  {externalDirectionsUrl && (
                    <a
                      href={externalDirectionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t('Fungua njia kwenye Google Maps', 'Open directions in Google Maps')}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 no-underline transition"
                    >
                      <ExternalLink size={12} />
                      <span className="hidden xs:inline">{t('Mwelekeo', 'Route')}</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Selected Vessel Detail & Quick Actions Panel */}
        <div
          className={
            layout === 'stacked'
              ? `${stickyCompactMobile && !mobileExpanded ? 'hidden lg:flex' : 'flex'} border-t border-slate-200 p-3.5 flex-col gap-3 bg-white`
              : `${compact ? 'lg:col-span-4' : 'xl:col-span-4'} border-t lg:border-t-0 lg:border-l border-slate-200 p-4 flex flex-col justify-between gap-3 bg-white`
          }
        >
          {activeSelection ? (
            layout === 'stacked' ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-[#052d56] text-white">
                        {activeSelection.boat.code || activeSelection.boat.regNo}
                      </span>
                      <h4 className="text-sm sm:text-base font-extrabold text-slate-900 m-0 leading-snug break-words">
                        {activeSelection.boat.name}
                      </h4>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${stateColors[activeSelection.freshness.state].bg} ${stateColors[activeSelection.freshness.state].text}`}>
                        {t(activeSelection.freshness.labelSw, activeSelection.freshness.labelEn)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 m-0 mt-0.5 leading-snug break-words">
                      {activeSelection.boat.captain} · {activeSelection.boat.landingSite}
                      {activeSelection.latestLoc?.areaName ? ` · ${activeSelection.latestLoc.areaName}` : ''}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
                    {activeSelection.openIncidents.length > 0 && onDispatchAssistance ? (
                      <button
                        type="button"
                        onClick={() => onDispatchAssistance(activeSelection.openIncidents[0])}
                        className="btn-accent justify-center min-h-[40px] text-xs py-1.5 px-3"
                      >
                        <AlertTriangle size={13} />
                        {t('Tuma Msaada', 'Dispatch Aid')}
                      </button>
                    ) : onReportIncident ? (
                      <button
                        type="button"
                        onClick={() => onReportIncident(activeSelection.boat.id)}
                        className="btn-secondary justify-center min-h-[40px] text-xs py-1.5 px-3 text-rose-700 border-rose-200 hover:bg-rose-50"
                      >
                        <ShieldAlert size={13} />
                        {t('Ripoti', 'Report')}
                      </button>
                    ) : null}

                    <a
                      href={`tel:${(activeSelection.boat.captainPhone || '').replace(/\s+/g, '')}`}
                      className="btn-secondary justify-center min-h-[40px] text-xs py-1.5 px-3 no-underline"
                    >
                      <Phone size={13} />
                      <span>{t('Piga', 'Call')}</span>
                    </a>

                    {onOpenBoatProfile && (
                      <button
                        type="button"
                        onClick={() => onOpenBoatProfile(activeSelection.boat.id)}
                        className="btn-primary col-span-2 sm:col-span-1 justify-center min-h-[40px] text-xs py-1.5 px-3"
                      >
                        <Ship size={13} />
                        {t('Wasifu wa Boti', 'Boat Profile')}
                      </button>
                    )}
                  </div>
                </div>

                {activeSelection.openIncidents.length > 0 && (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-rose-800">
                      <ShieldAlert size={14} className="shrink-0" />
                      {activeSelection.openIncidents[0].ref} · {activeSelection.openIncidents[0].type.replace('_', ' ').toUpperCase()}
                      <span className="font-normal text-rose-900">— {activeSelection.openIncidents[0].description}</span>
                    </span>
                    <span className="text-[11px] font-bold text-rose-700 bg-white/80 px-2 py-0.5 rounded border border-rose-200">
                      {activeSelection.openIncidents[0].status}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2 text-xs">
                  <div className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80 min-w-0">
                    <span className="text-[10px] text-slate-500 block">{t('Eneo la Mwisho', 'Last GPS')}</span>
                    <b className="font-mono text-slate-900 text-[11.5px] block mt-0.5 tabular-nums leading-tight break-words">
                      {activeSelection.latestLoc
                        ? `${activeSelection.latestLoc.lat.toFixed(4)}, ${activeSelection.latestLoc.lng.toFixed(4)}`
                        : t('Hakuna GPS', 'No GPS')}
                    </b>
                    <span className="text-[10px] text-slate-500 block leading-tight break-words">
                      {activeSelection.latestLoc ? `±${activeSelection.latestLoc.accuracyM}m · ${activeSelection.latestLoc.source}` : '—'}
                    </span>
                  </div>

                  <div className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80 min-w-0">
                    <span className="text-[10px] text-slate-500 block">{t('Mafuta & Safari', 'Fuel & Trip')}</span>
                    <b className="font-mono text-slate-900 text-[11.5px] block mt-0.5 tabular-nums leading-tight break-words">
                      {activeSelection.boat.estimatedFuelL ?? 0}L / {activeSelection.boat.fuelTankCapacityL || 120}L
                    </b>
                    <span className="text-[10px] text-slate-500 block leading-tight break-words">
                      {activeSelection.activeTrip ? activeSelection.activeTrip.tripNo : t('Imepaki gati', 'Docked')}
                    </span>
                  </div>

                  <div className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80 min-w-0 col-span-2 sm:col-span-1 flex sm:block items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] text-slate-500 block">{t('Mawasiliano', 'Signal')}</span>
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-slate-800 mt-0.5">
                        {activeSelection.latestLoc?.signalQuality === 'None' ? <WifiOff size={12} className="text-slate-400" /> : <Radio size={12} className="text-emerald-600" />}
                        {activeSelection.latestLoc?.signalQuality || 'Unknown'}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-600 block leading-snug break-words">
                      {activeSelection.latestLoc?.areaName || activeSelection.boat.landingSite}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-3">
                  {/* Vessel Title + Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-[#052d56] text-white">
                          {activeSelection.boat.code || activeSelection.boat.regNo}
                        </span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${stateColors[activeSelection.freshness.state].bg} ${stateColors[activeSelection.freshness.state].text}`}>
                          {t(activeSelection.freshness.labelSw, activeSelection.freshness.labelEn)}
                        </span>
                      </div>
                      <h4 className="text-base font-extrabold text-slate-900 mt-1.5 mb-0 leading-snug break-words">
                        {activeSelection.boat.name}
                      </h4>
                      <p className="text-xs text-slate-500 m-0 mt-0.5">
                        {activeSelection.boat.captain} · {activeSelection.boat.landingSite}
                      </p>
                    </div>
                  </div>

                  {/* Open Incident Callout if present */}
                  {activeSelection.openIncidents.length > 0 && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-800">
                          <ShieldAlert size={14} />
                          {activeSelection.openIncidents[0].ref} · {activeSelection.openIncidents[0].type.replace('_', ' ').toUpperCase()}
                        </span>
                        <span className="text-[11px] font-bold text-rose-700">
                          {activeSelection.openIncidents[0].status}
                        </span>
                      </div>
                      <p className="text-xs text-rose-900 m-0 leading-snug">
                        {activeSelection.openIncidents[0].description}
                      </p>
                    </div>
                  )}

                  {/* Telemetry Grid */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="text-[10.5px] text-slate-500 block">{t('Eneo la Mwisho', 'Last Position')}</span>
                      <b className="font-mono text-slate-900 text-xs block mt-0.5 tabular-nums">
                        {activeSelection.latestLoc
                          ? `${activeSelection.latestLoc.lat.toFixed(4)}, ${activeSelection.latestLoc.lng.toFixed(4)}`
                          : t('Hakuna GPS', 'No GPS')}
                      </b>
                      <span className="text-[10px] text-slate-500 block leading-tight break-words">
                        {activeSelection.latestLoc ? `±${activeSelection.latestLoc.accuracyM}m · ${activeSelection.latestLoc.source}` : '—'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="text-[10.5px] text-slate-500 block">{t('Mafuta & Safari', 'Fuel & Trip')}</span>
                      <b className="font-mono text-slate-900 text-xs block mt-0.5 tabular-nums">
                        {activeSelection.boat.estimatedFuelL ?? 0}L / {activeSelection.boat.fuelTankCapacityL || 120}L
                      </b>
                      <span className="text-[10px] text-slate-500 block leading-tight break-words">
                        {activeSelection.activeTrip ? activeSelection.activeTrip.tripNo : t('Imepaki gati', 'Docked')}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 col-span-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] text-slate-500 block">{t('Eneo / Sekta', 'Sector / Area')}</span>
                        <b className="text-xs text-slate-800 leading-snug break-words block">
                          {activeSelection.latestLoc?.areaName || activeSelection.boat.landingSite}
                        </b>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[10px] text-slate-500 block">{t('Mawasiliano', 'Signal')}</span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
                          {activeSelection.latestLoc?.signalQuality === 'None' ? <WifiOff size={12} className="text-slate-400" /> : <Radio size={12} className="text-emerald-600" />}
                          {activeSelection.latestLoc?.signalQuality || 'Unknown'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                  {onOpenBoatProfile && (
                    <button
                      type="button"
                      onClick={() => onOpenBoatProfile(activeSelection.boat.id)}
                      className="btn-primary text-xs py-2 col-span-2 justify-center"
                    >
                      <Ship size={14} />
                      {t('Fungua Wasifu wa Boti', 'Open Unified Boat Profile')}
                    </button>
                  )}

                  {activeSelection.openIncidents.length > 0 && onDispatchAssistance ? (
                    <button
                      type="button"
                      onClick={() => onDispatchAssistance(activeSelection.openIncidents[0])}
                      className="btn-accent text-xs py-2 justify-center"
                    >
                      <AlertTriangle size={13} />
                      {t('Tuma Msaada', 'Dispatch Aid')}
                    </button>
                  ) : onReportIncident ? (
                    <button
                      type="button"
                      onClick={() => onReportIncident(activeSelection.boat.id)}
                      className="btn-secondary text-xs py-2 justify-center text-rose-700 border-rose-200 hover:bg-rose-50"
                    >
                      <ShieldAlert size={13} />
                      {t('Ripoti Tatizo', 'Report Issue')}
                    </button>
                  ) : null}

                  <a
                    href={`tel:${(activeSelection.boat.captainPhone || '').replace(/\s+/g, '')}`}
                    className="btn-secondary text-xs py-2 justify-center no-underline"
                  >
                    <Phone size={13} />
                    {t('Piga Nahodha', 'Call Captain')}
                  </a>
                </div>
              </>
            )
          ) : (
            <div className="p-6 text-center text-xs text-slate-500">
              {t('Hakuna boti zilizosajiliwa.', 'No boats registered in this branch.')}
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Vessel Quick-Pick Strip */}
      <div className="px-3.5 py-2.5 border-t border-slate-200 bg-slate-50/60 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {enrichedBoats.map(item => {
          const isSel = activeSelection?.boat.id === item.boat.id
          return (
            <button
              key={item.boat.id}
              type="button"
              onClick={() => focusBoat(item)}
              className={`shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-left transition ${
                isSel
                  ? 'bg-[#052d56] text-white border-[#052d56] shadow-sm'
                  : item.hasAlert
                    ? 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100/80'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  item.hasAlert
                    ? 'bg-rose-500'
                    : item.freshness.state === 'live'
                      ? 'bg-emerald-500'
                      : item.freshness.state === 'recent'
                        ? 'bg-sky-500'
                        : item.freshness.state === 'stale'
                          ? 'bg-amber-500'
                          : 'bg-slate-400'
                }`}
              />
              <span className="font-mono text-xs font-bold">{item.boat.code || item.boat.regNo}</span>
              <span className={`text-[11px] leading-tight ${isSel ? 'text-sky-100' : 'text-slate-500'}`}>
                {item.boat.status}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
