import React, { useState } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  Thermometer,
  CheckCircle2,
  XCircle,
  FileCheck,
  Search,
  AlertTriangle,
  Info
} from 'lucide-react'
import { useS } from '../store'
import { useDevice } from '../device'
import { Modal, Field, Badge, FishPhoto, DetailModal, ViewBtn, f, fmtT } from '../ui'
import DataTable, { TableCode, TableStack, TableViewBtn } from '../components/DataTable'

export default function Quality() {
  const { s, a, me, t, spLabel, gradeLabel } = useS()
  const { lowBandwidthMode } = useDevice()
  const [mTab, setMTab] = useState('pending')
  const [b, setB] = useState(null)
  const [viewQc, setViewQc] = useState(null)
  const [d, setD] = useState({
    acc: '',
    temp: '2.2',
    reason: 'High core temperature',
    checklist: {
      eyes: true,
      gills: true,
      flesh: true,
      smell: true
    }
  })

  const pend = s.batches.filter(x => x.st === 'pending')
  const done = s.batches.filter(x => x.st !== 'pending')
  const totalAcc = done.reduce((t, x) => t + (x.kg - x.rej), 0)
  const totalRej = done.reduce((t, x) => t + x.rej, 0)
  const totalInspectedKg = totalAcc + totalRej
  const rejRate = totalInspectedKg ? Math.round((totalRej / totalInspectedKg) * 100) : 0

  const accKg = d.acc === '' ? (b ? b.kg : 0) : +d.acc
  const rejKg = b ? Math.max(0, b.kg - accKg) : 0

  const submitInspection = () => {
    if (!b) return
    a.inspect(b.id, accKg, d.temp === '' ? null : +d.temp, rejKg > 0 ? d.reason : '')
    setB(null)
  }

  return (
    <div className="page-body">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 m-0">{t('Udhibiti na Ukaguzi wa Ubora wa Samaki', 'Quality Control & Fish Inspection')}</h2>
          <p className="text-xs text-slate-500 m-0 mt-0.5">
            {t('Ukaguzi wa baridi, upimaji wa joto, na utengaji wa samaki wasiokidhi viwango.', 'Strict cold chain reception compliance: organoleptic testing, temperature logging, and rejection segregation.')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1.5">
            <CheckCircle2 size={14} className="text-emerald-600" /> {t('Kiwango cha TMDA / EU: Joto ≤ 4.0°C', 'TMDA / EU Standard: ≤ 4.0°C Core Temp')}
          </span>
        </div>
      </div>

      {/* Visual Quality Lab Header (compact on mobile / hidden photo on slow network) */}
      <div className="panel p-0 overflow-hidden flex flex-col md:flex-row items-center border border-slate-200">
        {!lowBandwidthMode && (
          <div className="hidden md:block w-full md:w-56 h-28 shrink-0 bg-slate-900 relative">
            <img
              src="/photos/quality-inspection.png"
              alt="Factory Quality Inspection"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
            <span className="absolute bottom-1.5 left-1.5 bg-slate-950/80 text-blue-300 text-[10px] font-mono px-1.5 py-0.5 rounded font-bold backdrop-blur-sm">
              {t('MAABARA YA UBORA', 'HACCP LAB')}
            </span>
          </div>
        )}
        <div className="p-3.5 flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 m-0">{t('Itifaki za Ukaguzi wa Ubora na Joto', 'Sensory & Temperature Inspection Protocols')}</h3>
            <p className="text-xs text-slate-500 m-0 mt-0.5">
              {t('Hakiki rangi ya matamvua, uimara wa nyama, macho safi, harufu nzuri, na joto ≤ 4.0°C.', 'Verify gill color (bright red), firm elasticity, clear eyes, fresh cucumber odor, and core temperature ≤ 4.0°C.')}
            </p>
          </div>
          <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto shrink-0">
            <ShieldCheck size={14} className="text-blue-600" /> {t('Madaraja ya FiRCIS', 'FiRCIS Grade Classification')}
          </span>
        </div>
      </div>

      {/* Quality KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon-wrap">
            <FileCheck size={22} />
          </div>
          <div className="kpi-content">
            <small>{t('Mizigo Iliyokaguliwa', 'Deliveries Inspected')}</small>
            <b>{done.length} <span className="text-xs font-sans text-slate-400">{t('mizigo', 'lots')}</span></b>
            <span className="kpi-sub">{pend.length} {t('inasubiri ukaguzi', 'pending review')}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap green">
            <CheckCircle2 size={22} />
          </div>
          <div className="kpi-content">
            <small>{t('Samaki Waliokubaliwa', 'Accepted Prime Seafood')}</small>
            <b>{f(totalAcc)} <span className="text-xs font-sans text-slate-400">kg</span></b>
            <span className="kpi-sub text-emerald-600 font-semibold">{t('Tayari kwa mauzo', 'Saleable inventory')}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap amber">
            <XCircle size={22} />
          </div>
          <div className="kpi-content">
            <small>Rejected / Substandard</small>
            <b>{f(totalRej)} <span className="text-xs font-sans text-slate-400">kg</span></b>
            <span className="kpi-sub text-rose-600 font-semibold">Segregated from chain</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap purple">
            <Thermometer size={22} />
          </div>
          <div className="kpi-content">
            <small>Defect / Rejection Rate</small>
            <b>{rejRate}%</b>
            <span className="kpi-sub">Tolerance threshold: &lt; 5%</span>
          </div>
        </div>
      </div>

      {/* Mobile Pill Tab Switcher */}
      <div className="flex md:hidden items-center gap-2 bg-slate-200/80 p-1 rounded-xl">
        <button
          type="button"
          onClick={() => setMTab('pending')}
          className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition ${
            mTab === 'pending' ? 'bg-[#052d56] text-white shadow-sm' : 'text-slate-600'
          }`}
        >
          {t('Inasubiri', 'Pending')} ({pend.length})
        </button>
        <button
          type="button"
          onClick={() => setMTab('inspected')}
          className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition ${
            mTab === 'inspected' ? 'bg-[#052d56] text-white shadow-sm' : 'text-slate-600'
          }`}
        >
          {t('Imekaguliwa', 'Inspected')} ({done.length})
        </button>
      </div>

      {/* Authentic Food Safety & Inspection Lab Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Inspection Protocols Guide with Real Image (desktop) */}
        <div className="hidden lg:flex panel lg:col-span-1 p-0 overflow-hidden">
          {!lowBandwidthMode && (
            <div className="relative h-44 bg-slate-900">
              <img
                src="/assets/aistudio/image_da307d78.png"
                alt="Quality Inspectors checking fresh fish"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover opacity-60"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/40 to-transparent p-4 flex flex-col justify-end">
                <span className="text-[11px] font-mono text-emerald-400 uppercase tracking-wider">HACCP &amp; FiRCIS Inspection</span>
                <h4 className="text-base font-bold text-white m-0">Freshness Verification Lab</h4>
              </div>
            </div>
          )}
          <div className="p-4 flex flex-col gap-3 text-xs text-slate-600">
            <div className="flex items-start gap-2">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
              <span><strong>{t('Macho:', 'Eyes:')}</strong> {t('Maangavu, yasiyo na ukungu, mboni nyeusi.', 'Convex, clear cornea, black pupils (no cloudiness).')}</span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
              <span><strong>{t('Matamvua:', 'Gills:')}</strong> {t('Mekundu safi, yasiyo na ute mzito.', 'Bright crimson/red, free of sticky slime or brown mucus.')}</span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
              <span><strong>{t('Nyama & Ngozi:', 'Flesh & Skin:')}</strong> {t('Ngumu, inayorudi ukibonyeza; magamba imara.', 'Firm, elastic to pressure; scales intact and glistening.')}</span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
              <span><strong>{t('Joto:', 'Temperature:')}</strong> {t('Lazima liwe kati ya 0.0°C na 4.0°C.', 'Core probe must measure between 0.0°C and 4.0°C.')}</span>
            </div>
          </div>
        </div>

        {/* Batches Awaiting Inspection */}
        <div className={`panel lg:col-span-2 ${mTab !== 'pending' ? 'hidden md:flex' : ''}`}>
          <div className="panel-header">
            <div>
              <h3>{t('Mizigo Inayosubiri Ukaguzi wa Ubora', 'Arrival Batches Awaiting Quality Sign-Off')}</h3>
              <p>{t('Samaki waliopokelewa mwaloni wakisubiri idhini ya mkaguzi', 'Fish landed at dock and held in chiller pending inspector approval')}</p>
            </div>
            <Badge variant={pend.length > 0 ? 'amber' : 'green'}>
              {pend.length} {t('Inasubiri', 'Pending')}
            </Badge>
          </div>

          {pend.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl">
              <ShieldCheck size={36} className="text-emerald-600 mx-auto mb-2" />
              <b className="text-sm text-slate-800 block">{t('Mizigo Yote Imekaguliwa', 'All Deliveries Inspected & Certified')}</b>
              <p className="text-xs text-slate-500 m-0">{t('Hakuna mzigo unaosubiri ukaguzi kwa sasa.', 'No incoming fish batches waiting for inspection.')}</p>
            </div>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="md:hidden flex flex-col gap-2.5">
                {pend.map(x => {
                  const supObj = s.suppliers.find(y => y.id === x.sup)
                  return (
                    <div key={x.id} className="mobile-card flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FishPhoto sp={x.sp} size={42} />
                          <div className="min-w-0">
                            <b className="text-sm text-slate-900 block leading-snug break-words">{spLabel(x.sp)} · {t('Daraja', 'Grade')}: {gradeLabel(x.grade)}</b>
                            <span className="text-[11px] font-mono text-blue-700 font-semibold">{x.no} · {x.pur}</span>
                          </div>
                        </div>
                        <Badge variant="amber">{f(x.kg)} kg</Badge>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 border-t border-slate-100 pt-2">
                        <span className="break-words">{supObj?.name || x.sup}</span>
                        <span className="font-medium text-slate-700 shrink-0">{x.site}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <ViewBtn onClick={() => setViewQc(x)} />
                        <button
                          type="button"
                          onClick={() => {
                            setB(x)
                            setD({
                              acc: String(x.kg),
                              temp: '2.1',
                              reason: 'High core temperature',
                              checklist: { eyes: true, gills: true, flesh: true, smell: true }
                            })
                          }}
                          className="btn-primary flex-1 bg-[#18b8b2] hover:bg-[#139c97] text-xs"
                        >
                          <ShieldCheck size={15} /> {t('Kagua & Idhinisha', 'Inspect & Grade')}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <DataTable
                  data={pend}
                  compact
                  showFilters={false}
                  onRowClick={x => setViewQc(x)}
                  columns={[
                    {
                      id: 'no',
                      header: t('Namba ya Mzigo', 'Batch Lot'),
                      accessorKey: 'no',
                      cell: ({ row }) => (
                        <TableStack
                          mono
                          title={<TableCode onClick={() => setViewQc(row.original)}>{row.original.no}</TableCode>}
                          sub={row.original.pur}
                        />
                      ),
                    },
                    {
                      id: 'species',
                      header: t('Samaki & Daraja', 'Fish & Grade'),
                      accessorFn: x => spLabel(x.sp),
                      cell: ({ row }) => (
                        <div className="flex items-center gap-2">
                          <FishPhoto sp={row.original.sp} size={32} />
                          <TableStack title={spLabel(row.original.sp)} sub={`${t('Daraja', 'Grade')}: ${gradeLabel(row.original.grade)}`} />
                        </div>
                      ),
                    },
                    {
                      id: 'sup',
                      header: t('Mvuvi / Mwalo', 'Supplier / Landing'),
                      accessorFn: x => s.suppliers.find(y => y.id === x.sup)?.name || x.sup,
                      cell: ({ row }) => (
                        <TableStack title={s.suppliers.find(y => y.id === row.original.sup)?.name || row.original.sup} sub={row.original.site} />
                      ),
                    },
                    {
                      id: 'kg',
                      header: t('Uzito Uliofika', 'Arrived Weight'),
                      accessorKey: 'kg',
                      cell: ({ row }) => <b className="font-mono text-slate-900">{f(row.original.kg)} kg</b>,
                    },
                    {
                      id: 'actions',
                      header: t('Kitendo', 'Action'),
                      meta: { align: 'right' },
                      cell: ({ row }) => {
                        const x = row.original
                        return (
                          <div className="flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
                            <TableViewBtn onClick={() => setViewQc(x)} />
                            <button
                              type="button"
                              onClick={() => {
                                setB(x)
                                setD({
                                  acc: String(x.kg),
                                  temp: '2.1',
                                  reason: 'High core temperature',
                                  checklist: { eyes: true, gills: true, flesh: true, smell: true },
                                })
                              }}
                              className="btn-primary text-xs py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-700"
                            >
                              <ShieldCheck size={14} /> {t('Kagua & Idhinisha', 'Inspect & Grade')}
                            </button>
                          </div>
                        )
                      },
                    },
                  ]}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Inspection History Log */}
      <div className={`panel p-0 overflow-hidden ${mTab !== 'inspected' ? 'hidden md:flex' : ''}`}>
        <div className="p-4 bg-slate-50 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 m-0">{t('Daftari la Ukaguzi & Vyeti vya Ubora', 'Inspection Log & Quality Certifications')}</h3>
          <p className="text-xs text-slate-500 m-0">{t('Kumbukumbu za mizigo iliyoidhinishwa kwa ajili ya viwanda', 'Verified audit records of fish lots approved for industrial processing')}</p>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden p-3 flex flex-col gap-2.5 bg-slate-50/50">
          {done.map(x => {
            const supObj = s.suppliers.find(y => y.id === x.sup)
            return (
              <div key={x.id} className="mobile-card flex flex-col gap-2.5" onClick={() => setViewQc(x)}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FishPhoto sp={x.sp} size={38} />
                    <div className="min-w-0">
                      <b className="text-sm text-slate-900 block leading-snug break-words">{spLabel(x.sp)} ({gradeLabel(x.grade)})</b>
                      <span className="text-[11px] font-mono text-slate-500">{x.no} · {supObj?.name || x.sup}</span>
                    </div>
                  </div>
                  <Badge variant={x.st === 'accepted' ? 'green' : 'red'}>
                    {x.st === 'accepted' ? t('Amethibitishwa', 'Certified') : t('Amekataliwa', 'Rejected')}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-xl p-2 border border-slate-100">
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-400 block leading-tight">{t('Joto', 'Temp')}</span>
                    <b className="font-mono text-emerald-700 block tabular-nums">{x.temp ? `${x.temp}°C` : '2.1°C'}</b>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-400 block leading-tight">{t('Kubaliwa', 'Accepted')}</span>
                    <b className="font-mono text-slate-900 block tabular-nums">{f(x.kg - (x.rej || 0))} kg</b>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-400 block leading-tight">{t('Kataliwa', 'Rejected')}</span>
                    <b className={`font-mono block tabular-nums ${x.rej > 0 ? 'text-rose-600' : 'text-slate-400'}`}>{f(x.rej || 0)} kg</b>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block p-1.5 bg-slate-50/30 min-w-0">
          <DataTable
            data={done}
            filterTitle={t('Vichujio vya Ukaguzi', 'Filters')}
            filterSubtitle={t('Tafuta na uchuje vyeti vya ubora', 'Search and filter inspected quality records')}
            searchPlaceholder={t('Tafuta kwa mzigo #, aina au mvuvi...', 'Search by batch #, species, supplier...')}
            searchAccessor={x => `${x.no} ${spLabel(x.sp)} ${s.suppliers.find(y => y.id === x.sup)?.name || x.sup} ${x.reason || ''}`}
            filters={[
              {
                key: 'st',
                label: t('Uamuzi Wote', 'All Verdicts'),
                options: [
                  { value: 'accepted', label: t('Amethibitishwa', 'Certified') },
                  { value: 'rejected', label: t('Amekataliwa', 'Rejected') },
                ],
              },
            ]}
            dateAccessor={x => x.insp || x.date}
            dateLabel={t('Tarehe ya ukaguzi', 'Inspection date')}
            onRowClick={x => setViewQc(x)}
            columns={[
              {
                id: 'no',
                header: t('Mzigo #', 'Batch #'),
                accessorKey: 'no',
                cell: ({ row }) => <TableCode onClick={() => setViewQc(row.original)}>{row.original.no}</TableCode>,
              },
              {
                id: 'species',
                header: t('Aina ya Samaki', 'Fish Species'),
                accessorFn: x => spLabel(x.sp),
                cell: ({ row }) => (
                  <div className="flex items-center gap-2">
                    <FishPhoto sp={row.original.sp} size={28} />
                    <TableStack title={spLabel(row.original.sp)} sub={`${t('Daraja', 'Grade')}: ${gradeLabel(row.original.grade)}`} />
                  </div>
                ),
              },
              {
                id: 'sup',
                header: t('Mvuvi / Mzabuni', 'Supplier'),
                accessorFn: x => s.suppliers.find(y => y.id === x.sup)?.name || x.sup,
                cell: ({ row }) => s.suppliers.find(y => y.id === row.original.sup)?.name || row.original.sup,
              },
              {
                id: 'temp',
                header: t('Joto', 'Core Temp'),
                accessorFn: x => Number(x.temp || 2.1),
                cell: ({ row }) => (
                  <span className="font-mono font-semibold text-emerald-700">
                    {row.original.temp ? `${row.original.temp}°C` : '2.1°C'}
                  </span>
                ),
              },
              {
                id: 'acceptedKg',
                header: t('Waliokubaliwa (kg)', 'Accepted (kg)'),
                accessorFn: x => x.kg - (x.rej || 0),
                cell: ({ row }) => <b className="font-mono text-emerald-700">{f(row.original.kg - (row.original.rej || 0))} kg</b>,
              },
              {
                id: 'rejKg',
                header: t('Waliokataliwa (kg)', 'Rejected (kg)'),
                accessorFn: x => x.rej || 0,
                cell: ({ row }) => (
                  <span className={`font-mono ${row.original.rej > 0 ? 'text-rose-600 font-bold' : 'text-slate-400'}`}>
                    {f(row.original.rej || 0)} kg
                  </span>
                ),
              },
              {
                id: 'reason',
                header: t('Sababu', 'Reason'),
                accessorKey: 'reason',
                cell: ({ row }) => (
                  <span className="text-xs text-slate-500">{row.original.reason || t('Hakuna (Ubora Bora)', 'None (Prime Quality)')}</span>
                ),
              },
              {
                id: 'insp',
                header: t('Tarehe', 'Inspection Date'),
                accessorFn: x => x.insp || x.date,
                cell: ({ row }) => <span className="text-xs font-mono text-slate-600">{row.original.insp || row.original.date}</span>,
              },
              {
                id: 'st',
                header: t('Uamuzi', 'Verdict'),
                accessorKey: 'st',
                cell: ({ row }) => (
                  <Badge variant={row.original.st === 'accepted' ? 'green' : 'red'}>
                    {row.original.st === 'accepted' ? t('Amethibitishwa', 'Certified') : t('Amekataliwa', 'Rejected')}
                  </Badge>
                ),
              },
              {
                id: 'actions',
                header: t('Vitendo', 'Actions'),
                meta: { align: 'right' },
                cell: ({ row }) => (
                  <div className="flex justify-end">
                    <TableViewBtn onClick={() => setViewQc(row.original)} />
                  </div>
                ),
              },
            ]}
          />
        </div>
      </div>

      {viewQc && (() => {
        const supObj = s.suppliers.find(y => y.id === viewQc.sup)
        return (
          <DetailModal
            title={`${t('Cheti & Taarifa za Ukaguzi:', 'Quality Inspection Details:')} ${viewQc.no}`}
            subtitle={`${spLabel(viewQc.sp)} (${t('Daraja', 'Grade')}: ${gradeLabel(viewQc.grade)}) · ${viewQc.site}`}
            badge={
              <Badge variant={viewQc.st === 'accepted' ? 'green' : viewQc.st === 'rejected' ? 'red' : 'amber'}>
                {viewQc.st === 'accepted' ? t('Amethibitishwa', 'Certified') : viewQc.st === 'rejected' ? t('Amekataliwa', 'Rejected') : t('Inasubiri Ukaguzi', 'Pending QC')}
              </Badge>
            }
            onClose={() => setViewQc(null)}
            fields={[
              { label: t('Namba ya Mzigo', 'Batch Lot'), value: viewQc.no, mono: true },
              { label: t('Namba ya Manunuzi', 'Purchase ID'), value: viewQc.pur, mono: true },
              { label: t('Aina ya Samaki', 'Fish Species'), value: `${spLabel(viewQc.sp)} (${t('Daraja', 'Grade')}: ${gradeLabel(viewQc.grade)})` },
              { label: t('Mvuvi / Mzabuni', 'Fisherman / Supplier'), value: supObj?.name || viewQc.sup },
              { label: t('Mwalo', 'Landing Site'), value: viewQc.site },
              { label: t('Joto la Ndani (HACCP)', 'Core Temp (HACCP)'), value: `${viewQc.temp || '2.1'}°C`, mono: true },
              { label: t('Uzito Uliofika', 'Arrived Weight'), value: `${f(viewQc.kg)} kg`, mono: true },
              { label: t('Uzito Uliokubaliwa', 'Accepted Weight'), value: `${f(viewQc.kg - (viewQc.rej || 0))} kg`, mono: true, highlight: true },
              { label: t('Uzito Uliokataliwa', 'Rejected Weight'), value: `${f(viewQc.rej || 0)} kg`, mono: true },
              { label: t('Sababu / Maoni', 'Reason / Notes'), value: viewQc.reason || t('Hakuna (Ubora Bora)', 'None (Prime Quality)') },
              { label: t('Tarehe ya Ukaguzi', 'Inspection Date'), value: viewQc.insp || viewQc.date, mono: true },
            ]}
          />
        )
      })()}

      {/* Inspect Batch Modal */}
      {b && (
        <Modal
          title={t(`Ukaguzi wa Ubora: ${b.no}`, `Quality Inspection: ${b.no}`)}
          subtitle={t(`Waliofika: ${f(b.kg)} kg ${spLabel(b.sp)} kutoka ${s.suppliers.find(y => y.id === b.sup)?.name}`, `Arrived: ${f(b.kg)} kg ${spLabel(b.sp)} from ${s.suppliers.find(y => y.id === b.sup)?.name}`)}
          onClose={() => setB(null)}
          maxWidth="max-w-xl"
        >
          <div className="flex flex-col gap-4">
            {/* Checklist */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-col gap-2 text-xs">
              <span className="font-bold text-slate-900 uppercase tracking-wide">
                {t('Orodha ya Ukaguzi wa Ubora (HACCP):', 'Organoleptic Quality Checklist (HACCP):')}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.checklist.eyes}
                    onChange={e => setD({ ...d, checklist: { ...d.checklist, eyes: e.target.checked } })}
                  />
                  <span>{t('Macho: Maangavu & Safi', 'Eyes: Clear & Convex')}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.checklist.gills}
                    onChange={e => setD({ ...d, checklist: { ...d.checklist, gills: e.target.checked } })}
                  />
                  <span>{t('Matamvua: Mekundu Safi', 'Gills: Bright Red / Pink')}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.checklist.flesh}
                    onChange={e => setD({ ...d, checklist: { ...d.checklist, flesh: e.target.checked } })}
                  />
                  <span>{t('Nyama: Ngumu & Imara', 'Flesh: Firm & Elastic')}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.checklist.smell}
                    onChange={e => setD({ ...d, checklist: { ...d.checklist, smell: e.target.checked } })}
                  />
                  <span>{t('Harufu: Safi ya Ziwa', 'Odor: Fresh Neutral Lake')}</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('Joto la Kupokelea (°C)', 'Reception Temp (°C)')} hint={t('Lengo: 0°C hadi 4°C', 'Target: 0°C to 4°C')}>
                <input
                  type="number"
                  step="0.1"
                  value={d.temp}
                  onChange={e => setD({ ...d, temp: e.target.value })}
                  className="input-field font-mono font-bold"
                />
              </Field>
              <Field label={t(`Uzito Uliokubaliwa (kati ya ${b.kg} kg)`, `Accepted Weight (of ${b.kg} kg)`)}>
                <input
                  type="number"
                  value={d.acc}
                  onChange={e => setD({ ...d, acc: e.target.value })}
                  className="input-field font-mono font-bold text-emerald-700"
                />
              </Field>
            </div>

            {rejKg > 0 && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex flex-col gap-2">
                <div className="flex justify-between items-center text-xs text-rose-900 font-bold">
                  <span>{t('Samaki Waliokataliwa:', 'Rejected Substandard Fish:')}</span>
                  <span className="font-mono text-sm">{f(rejKg)} kg</span>
                </div>
                <Field label={t('Sababu ya Kukataliwa', 'Reason for Rejection')}>
                  <select
                    value={d.reason}
                    onChange={e => setD({ ...d, reason: e.target.value })}
                    className="input-field bg-white"
                  >
                    <option value="High core temperature (>4.0°C)">{t('Joto kali (>4.0°C)', 'High core temperature (>4.0°C)')}</option>
                    <option value="Belly burst & organ degradation">{t('Kupasuka tumbo / kuharibika', 'Belly burst & organ degradation')}</option>
                    <option value="Mechanical crushed crate damage">{t('Kubondeka kwenye makreti', 'Mechanical crushed crate damage')}</option>
                    <option value="Foul stale odor / discoloration">{t('Harufu mbaya / kubadilika rangi', 'Foul stale odor / discoloration')}</option>
                    <option value="Undersized juvenile fish">{t('Samaki wadogo chini ya kipimo', 'Undersized juvenile fish')}</option>
                  </select>
                </Field>
                <p className="text-[11px] text-rose-700 m-0">
                  {t('Taarifa: Samaki waliokataliwa hawaingii kwenye stoo ya mauzo.', 'Notice: Rejected fish is blocked from entering saleable inventory and cannot be sold to factories.')}
                </p>
              </div>
            )}

            <div className="flex justify-between items-center pt-2">
              <button type="button" onClick={() => setB(null)} className="btn-secondary">
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={submitInspection}
                disabled={!(accKg >= 0 && accKg <= b.kg)}
                className="btn-primary bg-emerald-600 hover:bg-emerald-700"
              >
                <CheckCircle2 size={16} /> {t('Saini & Idhinisha Mzigo', 'Sign & Authorize Batch')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
