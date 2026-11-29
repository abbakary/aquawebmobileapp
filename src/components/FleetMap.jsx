import React, { useMemo, useState } from 'react'
import {
  Navigation,
  Anchor,
  AlertTriangle,
  WifiOff,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Route,
  Phone,
  Ship,
  Fuel as FuelIcon,
  ShieldAlert,
  ExternalLink,
  Clock,
  Radio
} from 'lucide-react'
import {
  useS,
  getLatestBoatLocation,
  getBoatLocationHistory,
  getLocationFreshness,
  getActiveBoatTrip,
  getOpenBoatIncidents
} from '../store'

// Lake Victoria operational bounding box (Mwanza -> Ukerewe -> Musoma -> Bukoba/Rubondo)
const BOUNDS = {
  minLat: -2.72,
  maxLat: -1.32,
  minLng: 31.62,
  maxLng: 34.02,
}

const LANDING_PORTS = [
  { id: 'port_kirumba', name: 'Kirumba Mwaloni (HQ)', lat: -2.512, lng: 32.898, primary: true },
  { id: 'port_nansio', name: 'Ukerewe · Nansio', lat: -2.118, lng: 33.048 },
  { id: 'port_musoma', name: 'Musoma · Mwigobero', lat: -1.505, lng: 33.802 },
  { id: 'port_kemondo', name: 'Bukoba · Kemondo', lat: -1.495, lng: 31.795 },
  { id: 'port_rubondo', name: 'Rubondo Island', lat: -2.312, lng: 31.862 },
  { id: 'port_kome', name: 'Kome Island', lat: -2.365, lng: 32.495 },
]

function project(lat, lng) {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * 1000
  const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * 580
  return {
    x: Math.max(24, Math.min(976, x)),
    y: Math.max(24, Math.min(556, y)),
  }
}

export default function FleetMap({
  selectedBoatId,
  onSelectBoat,
  onOpenBoatProfile,
  onDispatchAssistance,
  onReportIncident,
  compact = false,
}) {
  const { s, t } = useS()
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [filter, setFilter] = useState('all') // 'all' | 'alerts' | 'sea' | 'support'
  const [showTrails, setShowTrails] = useState(true)

  const boats = s?.boats || []

  const enrichedBoats = useMemo(() => {
    return boats.map(b => {
      const latestLoc = getLatestBoatLocation(s, b.id)
      const history = getBoatLocationHistory(s, b.id)
      const freshness = getLocationFreshness(latestLoc?.capturedAt, latestLoc?.signalQuality)
      const activeTrip = getActiveBoatTrip(s, b.id)
      const openIncidents = getOpenBoatIncidents(s, b.id)
      const hasAlert = openIncidents.length > 0 || b.status === 'Assistance Needed'
      const pos = latestLoc ? project(latestLoc.lat, latestLoc.lng) : project(-2.518, 32.905)
      return {
        boat: b,
        latestLoc,
        history,
        freshness,
        activeTrip,
        openIncidents,
        hasAlert,
        pos,
      }
    })
  }, [boats, s])

  const filtered = useMemo(() => {
    return enrichedBoats.filter(item => {
      if (filter === 'alerts') return item.hasAlert || item.freshness.state === 'stale'
      if (filter === 'sea') return item.boat.status === 'At Sea' || item.boat.status === 'Assistance Needed'
      if (filter === 'support') return item.boat.status === 'Support Dispatch' || item.boat.code === 'MT-002'
      return true
    })
  }, [enrichedBoats, filter])

  const activeSelection =
    enrichedBoats.find(item => item.boat.id === selectedBoatId) ||
    enrichedBoats.find(item => item.hasAlert) ||
    enrichedBoats[0] ||
    null

  const stateColors = {
    live: { fill: '#10b981', stroke: '#047857', text: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
    recent: { fill: '#0284c7', stroke: '#0369a1', text: 'text-sky-700', bg: 'bg-sky-50 border-sky-200' },
    stale: { fill: '#f59e0b', stroke: '#b45309', text: 'text-amber-800', bg: 'bg-amber-50 border-amber-200' },
    unavailable: { fill: '#64748b', stroke: '#334155', text: 'text-slate-600', bg: 'bg-slate-100 border-slate-300' },
  }

  const handleZoom = delta => {
    setZoom(z => Math.max(0.9, Math.min(2.4, Number((z + delta).toFixed(2)))))
  }

  const focusBoat = item => {
    if (onSelectBoat) onSelectBoat(item.boat.id)
    // Gentle pan toward selected vessel when zoomed in
    if (zoom > 1.05) {
      setPan({ x: (500 - item.pos.x) * 0.45, y: (290 - item.pos.y) * 0.45 })
    }
  }

  const counts = {
    live: enrichedBoats.filter(i => i.freshness.state === 'live').length,
    stale: enrichedBoats.filter(i => i.freshness.state === 'stale' || i.freshness.state === 'unavailable').length,
    alerts: enrichedBoats.filter(i => i.hasAlert).length,
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
      {/* Top Map Toolbar */}
      <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#052d56] text-white flex items-center justify-center shrink-0">
            <Navigation size={15} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 m-0 truncate">
              {t('Ramani ya Meli · Ziwa Victoria', 'Live Lake Victoria Fleet Map')}
            </h3>
            <p className="text-[11px] text-slate-500 m-0 truncate">
              {counts.live} {t('mubashara', 'live')} · {counts.alerts} {t('tahadhari', 'alerts')} · {counts.stale} {t('zamani/hafifu', 'stale/offline')}
            </p>
          </div>
        </div>

        {/* Filter Chips */}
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
        </div>
      </div>

      {/* Main Split: Maritime Chart + Selected Vessel Drawer */}
      <div className={`grid grid-cols-1 ${compact ? 'lg:grid-cols-12' : 'xl:grid-cols-12'}`}>
        {/* Interactive Maritime Chart */}
        <div className={`${compact ? 'lg:col-span-8' : 'xl:col-span-8'} relative bg-[#062444] overflow-hidden select-none`}>
          <div className={`relative w-full ${compact ? 'h-[300px] sm:h-[360px]' : 'h-[340px] sm:h-[430px]'}`}>
            <svg
              viewBox="0 0 1000 580"
              preserveAspectRatio="xMidYMid slice"
              className="w-full h-full block"
            >
              <defs>
                <linearGradient id="lakeWaterGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#082f57" />
                  <stop offset="55%" stopColor="#0b3b6b" />
                  <stop offset="100%" stopColor="#062240" />
                </linearGradient>
                <radialGradient id="radarGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                </radialGradient>
                <pattern id="latLngGrid" width="80" height="80" patternUnits="userSpaceOnUse">
                  <path d="M 80 0 L 0 0 0 80" fill="none" stroke="rgba(148, 197, 253, 0.08)" strokeWidth="1" />
                </pattern>
              </defs>

              {/* Water Canvas + Grid */}
              <rect width="1000" height="580" fill="url(#lakeWaterGrad)" />
              <rect width="1000" height="580" fill="url(#latLngGrid)" />

              <g
                transform={`translate(${500 + pan.x}, ${290 + pan.y}) scale(${zoom}) translate(-500, -290)`}
                style={{ transition: 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)' }}
              >
                {/* Stylized Shorelines (South Mwanza Gulf, East Musoma Coast, West Bukoba Coast, Ukerewe & Rubondo Islands) */}
                {/* Western Bukoba / Biharamulo shore */}
                <path
                  d="M0,0 L125,0 C110,95 95,180 120,260 C138,325 110,420 140,580 L0,580 Z"
                  fill="#103652"
                  stroke="#1e5378"
                  strokeWidth="1.5"
                />
                {/* Southern Mwanza & Sengerema Gulf */}
                <path
                  d="M120,580 C210,505 320,490 430,520 C515,542 548,475 568,492 C595,515 620,545 735,515 C840,488 920,510 1000,535 L1000,580 Z"
                  fill="#103652"
                  stroke="#1e5378"
                  strokeWidth="1.5"
                />
                {/* Eastern Mara / Musoma Coast */}
                <path
                  d="M1000,0 L885,0 C860,65 925,115 895,185 C875,235 935,310 960,410 L1000,535 Z"
                  fill="#103652"
                  stroke="#1e5378"
                  strokeWidth="1.5"
                />
                {/* Ukerewe Island */}
                <path
                  d="M535,288 C575,270 645,278 665,305 C678,325 650,350 600,348 C550,345 520,315 535,288 Z"
                  fill="#13405f"
                  stroke="#24628c"
                  strokeWidth="1.3"
                />
                {/* Rubondo Island */}
                <path
                  d="M95,380 C115,365 138,378 140,415 C142,445 115,460 95,442 C82,425 85,392 95,380 Z"
                  fill="#13405f"
                  stroke="#24628c"
                  strokeWidth="1.3"
                />
                {/* Kome Island */}
                <path
                  d="M340,405 C365,392 405,405 408,428 C400,446 355,448 338,430 Z"
                  fill="#13405f"
                  stroke="#24628c"
                  strokeWidth="1.3"
                />

                {/* Bathymetric / Shipping Lane Depth Contours */}
                <ellipse cx="470" cy="245" rx="235" ry="135" fill="none" stroke="rgba(56, 189, 248, 0.14)" strokeDasharray="6 6" />
                <ellipse cx="470" cy="245" rx="140" ry="80" fill="url(#radarGlow)" stroke="rgba(56, 189, 248, 0.16)" strokeDasharray="4 4" />

                {/* Landing Sites & Ports */}
                {LANDING_PORTS.map(port => {
                  const p = project(port.lat, port.lng)
                  return (
                    <g key={port.id} transform={`translate(${p.x}, ${p.y})`}>
                      <circle
                        r={port.primary ? 6.5 : 4.5}
                        fill={port.primary ? '#38bdf8' : '#7dd3fc'}
                        fillOpacity="0.25"
                        stroke="#7dd3fc"
                        strokeWidth="1.5"
                      />
                      <circle r={port.primary ? 2.5 : 1.8} fill="#e0f2fe" />
                      <text
                        x={8}
                        y={3}
                        fill="#bae6fd"
                        fontSize={port.primary ? '11.5' : '10'}
                        fontWeight={port.primary ? '700' : '600'}
                        style={{ textShadow: '0 1px 3px rgba(2, 12, 27, 0.9)' }}
                      >
                        {port.name}
                      </text>
                    </g>
                  )
                })}

                {/* Historical GPS Trails */}
                {showTrails && filtered.map(item => {
                  if (item.history.length < 2) return null
                  const isSel = activeSelection?.boat.id === item.boat.id
                  const pts = item.history
                    .slice()
                    .reverse()
                    .map(h => {
                      const pt = project(h.lat, h.lng)
                      return `${pt.x},${pt.y}`
                    })
                    .join(' ')
                  return (
                    <g key={`trail_${item.boat.id}`}>
                      <polyline
                        points={pts}
                        fill="none"
                        stroke={item.hasAlert ? '#fbbf24' : isSel ? '#38bdf8' : '#64748b'}
                        strokeWidth={isSel ? '2.5' : '1.4'}
                        strokeDasharray={item.freshness.state === 'stale' ? '4 4' : 'none'}
                        strokeOpacity={isSel ? 0.95 : 0.45}
                      />
                      {isSel && item.history.slice(1).map(h => {
                        const pt = project(h.lat, h.lng)
                        return (
                          <circle
                            key={h.id}
                            cx={pt.x}
                            cy={pt.y}
                            r="3.2"
                            fill="#0f172a"
                            stroke="#38bdf8"
                            strokeWidth="1.5"
                          />
                        )
                      })}
                    </g>
                  )
                })}

                {/* Vessel Markers */}
                {filtered.map(item => {
                  const { boat, pos, freshness, hasAlert, latestLoc } = item
                  const isSel = activeSelection?.boat.id === boat.id
                  const palette = stateColors[freshness.state]
                  const markerColor = hasAlert ? '#ef4444' : palette.fill
                  const accRadius = isSel && latestLoc ? Math.min(34, Math.max(14, latestLoc.accuracyM * 0.6)) : 0

                  return (
                    <g
                      key={boat.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      onClick={() => focusBoat(item)}
                      className="cursor-pointer"
                    >
                      {/* GPS Accuracy Circle when selected */}
                      {accRadius > 0 && (
                        <circle
                          r={accRadius}
                          fill={markerColor}
                          fillOpacity="0.12"
                          stroke={markerColor}
                          strokeOpacity="0.45"
                          strokeDasharray="3 3"
                        />
                      )}

                      {/* Emergency Alert Halo or Live Beacon Ring */}
                      {hasAlert && (
                        <circle
                          r="18"
                          fill="none"
                          stroke="#ef4444"
                          strokeWidth="2.2"
                          className="map-beacon-ring"
                        />
                      )}
                      {!hasAlert && freshness.state === 'live' && (
                        <circle
                          r="15"
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="1.5"
                          className="map-beacon-ring"
                        />
                      )}

                      {/* Stale / Unavailable outer dashed ring so old position NEVER looks live */}
                      {(freshness.state === 'stale' || freshness.state === 'unavailable') && (
                        <circle
                          r="13"
                          fill="none"
                          stroke={freshness.state === 'stale' ? '#f59e0b' : '#94a3b8'}
                          strokeWidth="1.5"
                          strokeDasharray="3 3"
                        />
                      )}

                      {/* Selection ring */}
                      {isSel && (
                        <circle r="15" fill="none" stroke="#ffffff" strokeWidth="2.2" />
                      )}

                      {/* Main Vessel Marker */}
                      <circle
                        r="9.5"
                        fill={markerColor}
                        stroke="#ffffff"
                        strokeWidth="2"
                      />

                      {/* Boat Code Label Pill */}
                      <g transform="translate(0, -18)">
                        <rect
                          x="-29"
                          y="-11"
                          width="58"
                          height="16"
                          rx="5"
                          fill={isSel ? '#ffffff' : '#041c36'}
                          fillOpacity={isSel ? '0.98' : '0.88'}
                          stroke={hasAlert ? '#ef4444' : isSel ? '#052d56' : 'rgba(255,255,255,0.28)'}
                          strokeWidth="1"
                        />
                        <text
                          x="0"
                          y="0.5"
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="800"
                          fontFamily="JetBrains Mono, monospace"
                          fill={isSel ? '#052d56' : '#f8fafc'}
                        >
                          {boat.code || boat.regNo}
                        </text>
                      </g>
                    </g>
                  )
                })}
              </g>
            </svg>

            {/* Map Zoom Controls */}
            <div className="absolute top-3 right-3 flex flex-col gap-1.5 z-10">
              <button
                type="button"
                onClick={() => handleZoom(0.25)}
                aria-label="Zoom in"
                className="w-9 h-9 rounded-xl bg-slate-950/75 hover:bg-slate-900 text-white border border-white/15 flex items-center justify-center backdrop-blur-sm transition"
              >
                <ZoomIn size={16} />
              </button>
              <button
                type="button"
                onClick={() => handleZoom(-0.25)}
                aria-label="Zoom out"
                className="w-9 h-9 rounded-xl bg-slate-950/75 hover:bg-slate-900 text-white border border-white/15 flex items-center justify-center backdrop-blur-sm transition"
              >
                <ZoomOut size={16} />
              </button>
              <button
                type="button"
                onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }) }}
                aria-label="Reset map view"
                className="w-9 h-9 rounded-xl bg-slate-950/75 hover:bg-slate-900 text-white border border-white/15 flex items-center justify-center backdrop-blur-sm transition"
              >
                <RotateCcw size={15} />
              </button>
            </div>

            {/* Position Freshness Legend (Explicit distinction: Live vs Recent vs Stale vs Unavailable) */}
            <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center gap-2 bg-slate-950/80 border border-white/15 backdrop-blur-sm rounded-xl px-3 py-1.5 text-[11px] text-slate-100">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-white/70" />
                {t('Mubashara (<10dk)', 'Live (<10m)')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500 border border-white/70" />
                {t('Hivi karibuni', 'Recent')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 border border-dashed border-white" />
                {t('Zamani (>1saa)', 'Stale (>1h)')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-500 border border-white/60" />
                {t('Haipatikani', 'Offline')}
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-300 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 border border-white" />
                {t('Tahadhari / SOS', 'Active Alert')}
              </span>
            </div>
          </div>
        </div>

        {/* Selected Vessel Detail & Quick Actions Panel */}
        <div className={`${compact ? 'lg:col-span-4' : 'xl:col-span-4'} border-t lg:border-t-0 lg:border-l border-slate-200 p-4 flex flex-col justify-between gap-3 bg-white`}>
          {activeSelection ? (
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
                    <h4 className="text-base font-extrabold text-slate-900 mt-1.5 mb-0 truncate">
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

                {/* Telemetry Grid (Tabular Numerals) */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="text-[10.5px] text-slate-500 block">{t('Eneo la Mwisho', 'Last Position')}</span>
                    <b className="font-mono text-slate-900 text-xs block mt-0.5 tabular-nums">
                      {activeSelection.latestLoc
                        ? `${activeSelection.latestLoc.lat.toFixed(4)}, ${activeSelection.latestLoc.lng.toFixed(4)}`
                        : t('Hakuna GPS', 'No GPS')}
                    </b>
                    <span className="text-[10.5px] text-slate-500 block truncate">
                      {activeSelection.latestLoc ? `±${activeSelection.latestLoc.accuracyM}m · ${activeSelection.latestLoc.source}` : '—'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="text-[10.5px] text-slate-500 block">{t('Mafuta & Safari', 'Fuel & Trip')}</span>
                    <b className="font-mono text-slate-900 text-xs block mt-0.5 tabular-nums">
                      {activeSelection.boat.estimatedFuelL ?? 0}L / {activeSelection.boat.fuelTankCapacityL || 120}L
                    </b>
                    <span className="text-[10.5px] text-slate-500 block truncate">
                      {activeSelection.activeTrip ? activeSelection.activeTrip.tripNo : t('Imepaki gati', 'Docked')}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 col-span-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10.5px] text-slate-500 block">{t('Eneo / Sekta', 'Sector / Area')}</span>
                      <b className="text-xs text-slate-800 truncate block">
                        {activeSelection.latestLoc?.areaName || activeSelection.boat.landingSite}
                      </b>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10.5px] text-slate-500 block">{t('Mawasiliano', 'Signal')}</span>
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
              <span className={`text-[11px] truncate max-w-[110px] ${isSel ? 'text-sky-100' : 'text-slate-500'}`}>
                {item.boat.status}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
