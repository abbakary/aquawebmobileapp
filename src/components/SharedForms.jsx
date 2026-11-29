import React, { useState, useEffect } from 'react'
import {
  Fuel as FuelIcon,
  ShieldAlert,
  Navigation,
  Wrench,
  Users,
  Anchor,
  LifeBuoy,
  CheckCircle2,
  Loader2,
  MapPin
} from 'lucide-react'
import { useS, SITES, getActiveBoatTrip, getLatestBoatLocation } from '../store'
import { Modal, Field, f, tzs } from '../ui'

// Helper: capture device GPS with realistic Lake Victoria fallback when denied/unavailable
export function captureBestGps(boat, latestLoc) {
  return new Promise(resolve => {
    const fallback = {
      lat: latestLoc?.lat ?? -2.418,
      lng: latestLoc?.lng ?? 32.725,
      accuracyM: 28,
      source: 'GPS (Simulated)',
      capturedAt: new Date().toISOString(),
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(fallback)
      return
    }
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        resolve(fallback)
      }
    }, 2800)

    navigator.geolocation.getCurrentPosition(
      pos => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          accuracyM: Math.round(pos.coords.accuracy || 12),
          source: 'GPS',
          capturedAt: new Date().toISOString(),
        })
      },
      () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(fallback)
      },
      { enableHighAccuracy: true, timeout: 2500, maximumAge: 15000 }
    )
  })
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. SHARED FUEL ISSUE FORM (Fuel Module, Boat Profile, Trip, Assistance)
// ═════════════════════════════════════════════════════════════════════════════
export function FuelIssueModal({
  open,
  onClose,
  defaultBoatId = '',
  defaultTripId = '',
  defaultSupId = '',
  incidentId = '',
  incidentRef = '',
  assistanceId = '',
  assistanceRef = '',
  defaultLitres = '40',
  onSuccess,
}) {
  const { s, a, t } = useS()
  const boats = s?.boats || []
  const tanks = s?.fuelTanks || []
  const suppliers = s?.suppliers || []
  const trips = s?.boatTrips || []

  const initialBoat = boats.find(b => b.id === defaultBoatId) || boats[0]
  const initialTank = tanks[0]

  const [form, setForm] = useState({
    boatId: defaultBoatId || initialBoat?.id || '',
    tripId: defaultTripId || '',
    supId: defaultSupId || initialBoat?.captainId || initialBoat?.ownerId || suppliers[0]?.id || '',
    tankId: initialTank?.id || '',
    litres: defaultLitres,
    price: String(initialTank?.sellPrice || 3300),
    paid: '0',
    arrangement: incidentId ? 'Assistance Dispatch (Company Covered)' : 'Credit (Deduct from Catch)',
    notes: incidentRef ? `Emergency resupply for ${incidentRef}${assistanceRef ? ` (${assistanceRef})` : ''}` : '',
  })

  useEffect(() => {
    if (!open) return
    const b = boats.find(x => x.id === defaultBoatId) || boats[0]
    const tk = tanks[0]
    const activeTr = b ? getActiveBoatTrip(s, b.id) : null
    setForm({
      boatId: defaultBoatId || b?.id || '',
      tripId: defaultTripId || activeTr?.id || '',
      supId: defaultSupId || b?.captainId || b?.ownerId || suppliers[0]?.id || '',
      tankId: tk?.id || '',
      litres: defaultLitres || '40',
      price: String(tk?.sellPrice || 3300),
      paid: '0',
      arrangement: incidentId ? 'Assistance Dispatch (Company Covered)' : 'Credit (Deduct from Catch)',
      notes: incidentRef ? `Emergency resupply for ${incidentRef}${assistanceRef ? ` (${assistanceRef})` : ''}` : '',
    })
  }, [open, defaultBoatId, defaultTripId, defaultSupId, incidentId, incidentRef, assistanceRef, defaultLitres])

  if (!open) return null

  const selectedTank = tanks.find(tk => tk.id === form.tankId) || tanks[0]
  const totalCost = (+form.litres || 0) * (+form.price || 0)
  const boatTrips = trips.filter(tr => tr.boatId === form.boatId)

  const submit = async () => {
    if (!form.boatId || !form.tankId || (+form.litres || 0) <= 0) return
    const res = await a.issueFuel({
      boatId: form.boatId,
      tripId: form.tripId,
      supId: form.supId,
      tankId: form.tankId,
      litres: +form.litres,
      price: +form.price,
      paid: +form.paid || 0,
      arrangement: form.arrangement,
      notes: form.notes,
      incidentId,
      assistanceId,
    })
    if (onSuccess) onSuccess(res)
    onClose()
  }

  return (
    <Modal
      title={t('Toa Mafuta kwa Boti / Mvuvi', 'Issue Fuel to Boat / Fisherman')}
      subtitle={
        incidentRef
          ? t(`Imeunganishwa na tukio ${incidentRef} — rekodi moja pekee ya mafuta`, `Linked to ${incidentRef} — single authoritative fuel transaction`)
          : t('Fomu moja rasmi ya utoaji mafuta', 'Authoritative fuel dispensary transaction')
      }
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <div className="space-y-3">
        {incidentRef && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
            <span className="font-semibold">
              {t('Tukio lililounganishwa:', 'Linked Incident:')} <b className="font-mono">{incidentRef}</b>
              {assistanceRef && <> · <b className="font-mono">{assistanceRef}</b></>}
            </span>
            <FuelIcon size={15} className="text-amber-700 shrink-0" />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t('Boti / Mtubwi', 'Boat')}>
            <select
              value={form.boatId}
              onChange={e => {
                const b = boats.find(x => x.id === e.target.value)
                const activeTr = getActiveBoatTrip(s, e.target.value)
                setForm(f => ({
                  ...f,
                  boatId: e.target.value,
                  supId: b?.captainId || b?.ownerId || f.supId,
                  tripId: activeTr?.id || '',
                }))
              }}
              className="input-field"
            >
              {boats.map(b => (
                <option key={b.id} value={b.id}>
                  {b.code || b.regNo} · {b.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t('Safari (Hiari)', 'Trip (Optional)')}>
            <select
              value={form.tripId}
              onChange={e => setForm(f => ({ ...f, tripId: e.target.value }))}
              className="input-field"
            >
              <option value="">{t('— Bila safari maalum —', '— General / No active trip —')}</option>
              {boatTrips.map(tr => (
                <option key={tr.id} value={tr.id}>
                  {tr.tripNo} ({tr.status})
                </option>
              ))}
            </select>
          </Field>

          <Field label={t('Mvuvi / Nahodha', 'Fisherman / Captain')}>
            <select
              value={form.supId}
              onChange={e => setForm(f => ({ ...f, supId: e.target.value }))}
              className="input-field"
            >
              {suppliers.map(sup => (
                <option key={sup.id} value={sup.id}>{sup.name}</option>
              ))}
            </select>
          </Field>

          <Field label={t('Tanki la Mafuta', 'Dispensary Tank')}>
            <select
              value={form.tankId}
              onChange={e => {
                const tk = tanks.find(x => x.id === e.target.value)
                setForm(f => ({ ...f, tankId: e.target.value, price: String(tk?.sellPrice || f.price) }))
              }}
              className="input-field"
            >
              {tanks.map(tk => (
                <option key={tk.id} value={tk.id}>
                  {tk.fuel} · {tk.name} ({f(tk.current)}L)
                </option>
              ))}
            </select>
          </Field>

          <Field label={t('Kiasi (Lita)', 'Quantity (Litres)')}>
            <input
              type="number"
              min="1"
              value={form.litres}
              onChange={e => setForm(f => ({ ...f, litres: e.target.value }))}
              className="input-field font-mono font-bold"
            />
          </Field>

          <Field label={t('Bei kwa Lita (TZS)', 'Unit Price (TZS / L)')}>
            <input
              type="number"
              min="0"
              value={form.price}
              onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
              className="input-field font-mono font-bold"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t('Utaratibu wa Malipo', 'Payment / Recovery')}>
            <select
              value={form.arrangement}
              onChange={e => setForm(f => ({ ...f, arrangement: e.target.value }))}
              className="input-field"
            >
              <option value="Credit (Deduct from Catch)">{t('Mkopo (Katwa kwenye Samaki)', 'Credit (Deduct from Catch)')}</option>
              <option value="Paid Cash">{t('Taslimu / M-Pesa Sasa', 'Paid Cash / Mobile')}</option>
              <option value="Partial">{t('Malipo ya Awali + Deni', 'Partial Cash + Credit')}</option>
              <option value="Assistance Dispatch (Company Covered)">{t('Msaada wa Dharura (Kampuni)', 'Assistance Dispatch (Company)')}</option>
            </select>
          </Field>

          <Field label={t('Malipo ya Sasa (TZS)', 'Paid Now (TZS)')}>
            <input
              type="number"
              min="0"
              value={form.paid}
              onChange={e => setForm(f => ({ ...f, paid: e.target.value }))}
              className="input-field font-mono"
            />
          </Field>
        </div>

        <Field label={t('Maelezo / Idhini', 'Notes / Approval')}>
          <input
            type="text"
            value={form.notes}
            onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            placeholder={t('Mf. Mafuta ya msaada au safari ya Kome...', 'e.g. Support resupply or departure fill')}
            className="input-field"
          />
        </Field>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
          <div>
            <span className="text-slate-500 block">{t('Jumla ya Gharama', 'Total Fuel Value')}</span>
            <b className="font-mono text-base text-slate-900 tabular-nums">{tzs(totalCost)}</b>
          </div>
          {selectedTank && (
            <div className="text-right">
              <span className="text-slate-500 block">{t('Stoo Baada ya Kutoa', 'Tank After Issue')}</span>
              <b className="font-mono text-slate-800 tabular-nums">
                {f(Math.max(0, (selectedTank.current || 0) - (+form.litres || 0)))} L
              </b>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            {t('Ghairi', 'Cancel')}
          </button>
          <button type="button" onClick={submit} className="btn-primary">
            <CheckCircle2 size={15} />
            {t('Thibitisha Utoaji Mafuta', 'Record Fuel Issue')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. SHARED CREW ASSIGNMENT MODAL (Boat Profile & Crew Directory)
// ═════════════════════════════════════════════════════════════════════════════
export function CrewAssignModal({ open, onClose, defaultBoatId = '' }) {
  const { s, a, t } = useS()
  const boats = s?.boats || []
  const suppliers = s?.suppliers || []

  const [form, setForm] = useState({
    boatId: defaultBoatId || boats[0]?.id || '',
    supId: suppliers[0]?.id || '',
    fishermanName: '',
    position: 'Crew',
    accountType: 'Permanent',
    phone: '',
    rateAgreement: '12% Catch Share',
  })

  useEffect(() => {
    if (!open) return
    const firstSup = suppliers[0]
    setForm({
      boatId: defaultBoatId || boats[0]?.id || '',
      supId: firstSup?.id || '',
      fishermanName: firstSup?.name || '',
      position: 'Crew',
      accountType: 'Permanent',
      phone: firstSup?.phone || '',
      rateAgreement: '12% Catch Share',
    })
  }, [open, defaultBoatId])

  if (!open) return null

  const submit = async () => {
    const boat = boats.find(b => b.id === form.boatId)
    if (!boat || !form.fishermanName.trim()) return
    await a.assignBoatCrew({
      boatId: boat.id,
      boatReg: boat.regNo || boat.code,
      boatName: boat.name,
      supId: form.supId,
      fishermanName: form.fishermanName.trim(),
      position: form.position,
      accountType: form.accountType,
      phone: form.phone,
      rateAgreement: form.rateAgreement,
      startDate: new Date().toISOString().slice(0, 10),
    })
    onClose()
  }

  return (
    <Modal
      title={t('Panga Mvuvi Kwenye Boti', 'Assign Fisherman to Boat')}
      subtitle={t('Huhifadhi historia ya wahudumu waliopita na akaunti binafsi ya mvuvi', 'Preserves previous crew history and individual fisherman account')}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <div className="space-y-3">
        <Field label={t('Boti', 'Boat')}>
          <select value={form.boatId} onChange={e => setForm(f => ({ ...f, boatId: e.target.value }))} className="input-field">
            {boats.map(b => <option key={b.id} value={b.id}>{b.code || b.regNo} · {b.name}</option>)}
          </select>
        </Field>
        <Field label={t('Akaunti ya Mvuvi Iliyopo', 'Linked Fisherman Account')}>
          <select
            value={form.supId}
            onChange={e => {
              const sup = suppliers.find(x => x.id === e.target.value)
              setForm(f => ({ ...f, supId: e.target.value, fishermanName: sup?.name || f.fishermanName, phone: sup?.phone || f.phone }))
            }}
            className="input-field"
          >
            {suppliers.map(sup => <option key={sup.id} value={sup.id}>{sup.name} ({sup.site})</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t('Jina la Mvuvi', 'Crew Member Name')}>
            <input
              type="text"
              value={form.fishermanName}
              onChange={e => setForm(f => ({ ...f, fishermanName: e.target.value }))}
              className="input-field"
            />
          </Field>
          <Field label={t('Cheo Botini', 'Role on Boat')}>
            <select value={form.position} onChange={e => setForm(f => ({ ...f, position: e.target.value }))} className="input-field">
              <option value="Captain">{t('Nahodha (Captain)', 'Captain')}</option>
              <option value="Engine & Nets">{t('Fundi Injini & Nyavu', 'Engine & Nets')}</option>
              <option value="Crew">{t('Mvuvi / Baharia', 'Crew / Deckhand')}</option>
              <option value="Netsman">{t('Mpiga Nyavu', 'Netsman')}</option>
            </select>
          </Field>
          <Field label={t('Simu', 'Phone')}>
            <input type="tel" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} className="input-field" />
          </Field>
          <Field label={t('Makubaliano', 'Compensation')}>
            <input type="text" value={form.rateAgreement} onChange={e => setForm(f => ({ ...f, rateAgreement: e.target.value }))} className="input-field" />
          </Field>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">{t('Ghairi', 'Cancel')}</button>
          <button type="button" onClick={submit} className="btn-primary">
            <Users size={15} /> {t('Hifadhi Mpangilio', 'Assign Crew')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. SHARED TRIP START / END FORM (Boat Profile, Dashboard, Fleet)
// ═════════════════════════════════════════════════════════════════════════════
export function TripFormModal({ open, onClose, defaultBoatId = '', activeTrip = null }) {
  const { s, a, t } = useS()
  const boats = s?.boats || []
  const isClosing = Boolean(activeTrip)

  const [form, setForm] = useState({
    boatId: defaultBoatId || boats[0]?.id || '',
    targetArea: 'Kome Deep Channel',
    crewCount: '4',
    fuelIssuedL: '60',
    expectedHours: '10',
    estimatedCatchKg: String(activeTrip?.estimatedCatchKg || 450),
    notes: '',
  })

  useEffect(() => {
    if (!open) return
    setForm({
      boatId: activeTrip?.boatId || defaultBoatId || boats[0]?.id || '',
      targetArea: 'Kome Deep Channel',
      crewCount: '4',
      fuelIssuedL: '60',
      expectedHours: '10',
      estimatedCatchKg: String(activeTrip?.estimatedCatchKg || 450),
      notes: '',
    })
  }, [open, defaultBoatId, activeTrip])

  if (!open) return null

  const submit = async () => {
    if (isClosing) {
      await a.endTrip(activeTrip.id, {
        estimatedCatchKg: +form.estimatedCatchKg || 0,
        notes: form.notes,
      })
    } else {
      const boat = boats.find(b => b.id === form.boatId)
      const exp = new Date(Date.now() + (+form.expectedHours || 10) * 3600000).toISOString()
      await a.startTrip({
        boatId: form.boatId,
        captainId: boat?.captainId,
        captainName: boat?.captain,
        landingSite: boat?.landingSite,
        targetArea: form.targetArea,
        crewCount: +form.crewCount || 4,
        fuelIssuedL: +form.fuelIssuedL || 0,
        expectedReturnAt: exp,
        notes: form.notes,
      })
    }
    onClose()
  }

  return (
    <Modal
      title={isClosing ? t(`Maliza Safari · ${activeTrip.tripNo}`, `Complete Trip · ${activeTrip.tripNo}`) : t('Anzisha Safari Mpya ya Uvuvi', 'Start Fishing Trip')}
      subtitle={isClosing ? t('Rekodi kurejea kwa boti na makadirio ya samaki', 'Log vessel return and landed catch summary') : t('Chagua boti, eneo lengwa, wahudumu na muda wa kurudi', 'Set departure area, crew count, and expected return')}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <div className="space-y-3">
        {!isClosing ? (
          <>
            <Field label={t('Boti', 'Vessel')}>
              <select value={form.boatId} onChange={e => setForm(f => ({ ...f, boatId: e.target.value }))} className="input-field">
                {boats.map(b => <option key={b.id} value={b.id}>{b.code || b.regNo} · {b.name}</option>)}
              </select>
            </Field>
            <Field label={t('Eneo Lengwa la Uvuvi', 'Target Fishing Sector')}>
              <input type="text" value={form.targetArea} onChange={e => setForm(f => ({ ...f, targetArea: e.target.value }))} className="input-field" />
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label={t('Wahudumu', 'Crew')}>
                <input type="number" value={form.crewCount} onChange={e => setForm(f => ({ ...f, crewCount: e.target.value }))} className="input-field font-mono" />
              </Field>
              <Field label={t('Mafuta (L)', 'Fuel (L)')}>
                <input type="number" value={form.fuelIssuedL} onChange={e => setForm(f => ({ ...f, fuelIssuedL: e.target.value }))} className="input-field font-mono" />
              </Field>
              <Field label={t('Saa za Safari', 'Est. Hours')}>
                <input type="number" value={form.expectedHours} onChange={e => setForm(f => ({ ...f, expectedHours: e.target.value }))} className="input-field font-mono" />
              </Field>
            </div>
          </>
        ) : (
          <Field label={t('Makadirio ya Samaki Waliovuliwa (kg)', 'Landed Catch Estimate (kg)')}>
            <input type="number" value={form.estimatedCatchKg} onChange={e => setForm(f => ({ ...f, estimatedCatchKg: e.target.value }))} className="input-field font-mono font-bold" />
          </Field>
        )}
        <Field label={t('Maelezo', 'Notes')}>
          <input type="text" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder={t('Maelezo ya ziada...', 'Optional trip notes...')} className="input-field" />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">{t('Ghairi', 'Cancel')}</button>
          <button type="button" onClick={submit} className="btn-primary">
            <Anchor size={15} /> {isClosing ? t('Maliza Safari', 'Complete Return') : t('Anzisha Safari', 'Start Trip')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 4. ONE COMMON SAFETY INCIDENT MODAL (Conditional fields by Incident Type)
// ═════════════════════════════════════════════════════════════════════════════
export function SafetyIncidentModal({
  open,
  onClose,
  defaultBoatId = '',
  defaultType = 'low_fuel',
  onSuccess,
}) {
  const { s, a, t, me } = useS()
  const boats = s?.boats || []
  const [capturingGps, setCapturingGps] = useState(false)
  const [form, setForm] = useState({
    boatId: defaultBoatId || boats[0]?.id || '',
    type: defaultType || 'low_fuel',
    severity: 'High',
    fuelRemainingL: '12',
    engineSymptoms: '',
    crewAffected: '1',
    areaName: '',
    lat: '',
    lng: '',
    accuracyM: '14',
    locationSource: 'GPS',
    description: '',
  })

  useEffect(() => {
    if (!open) return
    const b = boats.find(x => x.id === defaultBoatId) || boats[0]
    const latest = b ? getLatestBoatLocation(s, b.id) : null
    setForm({
      boatId: b?.id || '',
      type: defaultType || 'low_fuel',
      severity: defaultType === 'sos' || defaultType === 'medical' ? 'Critical' : 'High',
      fuelRemainingL: String(b?.estimatedFuelL ?? 12),
      engineSymptoms: '',
      crewAffected: '1',
      areaName: latest?.areaName || b?.landingSite || SITES[0],
      lat: latest ? String(latest.lat) : '-2.418',
      lng: latest ? String(latest.lng) : '32.725',
      accuracyM: '14',
      locationSource: 'GPS',
      description: '',
    })
  }, [open, defaultBoatId, defaultType])

  if (!open) return null

  const refreshGps = async () => {
    setCapturingGps(true)
    const boat = boats.find(b => b.id === form.boatId)
    const latest = boat ? getLatestBoatLocation(s, boat.id) : null
    const gps = await captureBestGps(boat, latest)
    setForm(f => ({
      ...f,
      lat: String(gps.lat),
      lng: String(gps.lng),
      accuracyM: String(gps.accuracyM),
      locationSource: gps.source,
    }))
    setCapturingGps(false)
  }

  const submit = async () => {
    if (!form.boatId) return
    const res = await a.reportSafetyIncident({
      boatId: form.boatId,
      type: form.type,
      severity: form.severity,
      reporterName: me?.name,
      fuelRemainingL: form.type === 'low_fuel' ? form.fuelRemainingL : null,
      engineSymptoms: form.type === 'breakdown' ? form.engineSymptoms : '',
      crewAffected: form.type === 'medical' ? form.crewAffected : '',
      areaName: form.areaName,
      lat: form.lat !== '' ? +form.lat : null,
      lng: form.lng !== '' ? +form.lng : null,
      accuracyM: +form.accuracyM || 15,
      locationSource: form.locationSource,
      description: form.description || `${form.type.replace('_', ' ')} reported from ${form.areaName}`,
    })
    if (onSuccess) onSuccess(res)
    onClose()
  }

  return (
    <Modal
      title={t('Ripoti Tukio la Usalama', 'Report Safety / Vessel Incident')}
      subtitle={t('Fomu moja ya pamoja: hutengeneza INC-2026-XXXXX na kunasa GPS ya boti', 'Unified incident form: auto-links boat, active trip, GPS & creates INC reference')}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t('Boti', 'Vessel')}>
            <select value={form.boatId} onChange={e => setForm(f => ({ ...f, boatId: e.target.value }))} className="input-field">
              {boats.map(b => <option key={b.id} value={b.id}>{b.code || b.regNo} · {b.name}</option>)}
            </select>
          </Field>

          <Field label={t('Aina ya Tukio', 'Incident Type')}>
            <select
              value={form.type}
              onChange={e => {
                const tp = e.target.value
                setForm(f => ({
                  ...f,
                  type: tp,
                  severity: tp === 'sos' || tp === 'medical' ? 'Critical' : tp === 'overdue' ? 'Medium' : 'High',
                }))
              }}
              className="input-field font-semibold"
            >
              <option value="low_fuel">{t('Mafuta yanaisha (Low Fuel)', 'Low Fuel (Mafuta yanaisha)')}</option>
              <option value="breakdown">{t('Boti / Injini imeharibika', 'Engine / Boat Breakdown')}</option>
              <option value="sos">{t('Dharura SOS', 'SOS Emergency')}</option>
              <option value="overdue">{t('Boti imechelewa / Haionekani', 'Overdue / Missing Vessel')}</option>
              <option value="medical">{t('Dharura ya Afya / Mhudumu', 'Medical / Crew Emergency')}</option>
              <option value="other">{t('Tatizo Jingine', 'Other Incident')}</option>
            </select>
          </Field>
        </div>

        {/* Conditional Fields Based on Incident Type */}
        {form.type === 'low_fuel' && (
          <Field label={t('Makadirio ya Mafuta Yaliyobaki (Lita)', 'Estimated Fuel Remaining (Litres)')}>
            <input
              type="number"
              value={form.fuelRemainingL}
              onChange={e => setForm(f => ({ ...f, fuelRemainingL: e.target.value }))}
              className="input-field font-mono font-bold"
            />
          </Field>
        )}

        {form.type === 'breakdown' && (
          <Field label={t('Dalili za Hitilafu ya Injini / Boti', 'Engine / Hull Symptoms')}>
            <input
              type="text"
              value={form.engineSymptoms}
              onChange={e => setForm(f => ({ ...f, engineSymptoms: e.target.value }))}
              placeholder={t('Mf. Injini imezima, maji ya kupoza hayatoki...', 'e.g. Fuel pump stall, prop strike, overheating')}
              className="input-field"
            />
          </Field>
        )}

        {form.type === 'medical' && (
          <Field label={t('Idadi ya Wahudumu Walioathirika', 'Crew Members Affected')}>
            <input
              type="number"
              min="1"
              value={form.crewAffected}
              onChange={e => setForm(f => ({ ...f, crewAffected: e.target.value }))}
              className="input-field font-mono"
            />
          </Field>
        )}

        {(form.type === 'sos' || form.type === 'other') && (
          <Field label={t('Kiwango cha Dharura', 'Severity Level')}>
            <select value={form.severity} onChange={e => setForm(f => ({ ...f, severity: e.target.value }))} className="input-field">
              <option value="Critical">{t('Hatari Kuu (Critical)', 'Critical')}</option>
              <option value="High">{t('Juu (High)', 'High')}</option>
              <option value="Medium">{t('Wastani (Medium)', 'Medium')}</option>
            </select>
          </Field>
        )}

        {/* GPS & Location Section */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
              <MapPin size={14} className="text-blue-700" />
              {t('Eneo la Tukio & GPS', 'Captured GPS Position')}
            </span>
            <button
              type="button"
              onClick={refreshGps}
              disabled={capturingGps}
              className="text-xs font-bold text-blue-700 hover:underline inline-flex items-center gap-1"
            >
              {capturingGps ? <Loader2 size={12} className="animate-spin" /> : <Navigation size={12} />}
              {t('Nasa GPS Sasa', 'Capture GPS')}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={form.areaName}
              onChange={e => setForm(f => ({ ...f, areaName: e.target.value }))}
              placeholder={t('Eneo / Kisiwa', 'Sector / Area')}
              className="input-field text-xs sm:col-span-1"
            />
            <input
              type="text"
              value={form.lat}
              onChange={e => setForm(f => ({ ...f, lat: e.target.value, locationSource: 'Manual Area' }))}
              placeholder="Lat"
              className="input-field font-mono text-xs"
            />
            <input
              type="text"
              value={form.lng}
              onChange={e => setForm(f => ({ ...f, lng: e.target.value, locationSource: 'Manual Area' }))}
              placeholder="Lng"
              className="input-field font-mono text-xs"
            />
          </div>
        </div>

        <Field label={t('Maelezo ya Tukio', 'Description')}>
          <textarea
            rows={2}
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder={t('Eleza hali ilivyo na msaada unaohitajika...', 'Describe situation and requested support...')}
            className="input-field"
          />
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-secondary">{t('Ghairi', 'Cancel')}</button>
          <button type="button" onClick={submit} className="btn-accent">
            <ShieldAlert size={15} /> {t('Tuma Ripoti ya Tukio', 'Submit Incident Report')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. ASSISTANCE DISPATCH MODAL (Incident + Registered Support Boat)
// ═════════════════════════════════════════════════════════════════════════════
export function AssistanceDispatchModal({ open, onClose, incident, onSuccess }) {
  const { s, a, t, me } = useS()
  const boats = s?.boats || []
  const supportCandidates = boats.filter(b => b.id !== incident?.boatId)

  const [form, setForm] = useState({
    supportBoatId: supportCandidates.find(b => b.code === 'MT-002')?.id || supportCandidates[0]?.id || '',
    assignedManager: me?.name || 'Neema Mwita',
    etaMinutes: '45',
    notes: '',
  })

  useEffect(() => {
    if (!open || !incident) return
    const candidates = boats.filter(b => b.id !== incident.boatId)
    setForm({
      supportBoatId: candidates.find(b => b.code === 'MT-002')?.id || candidates[0]?.id || '',
      assignedManager: me?.name || 'Neema Mwita',
      etaMinutes: '45',
      notes: incident.type === 'low_fuel' ? 'Dispatch with 40L reserve fuel & towing line' : 'Rapid assistance dispatch',
    })
  }, [open, incident])

  if (!open || !incident) return null

  const submit = async () => {
    if (!form.supportBoatId) return
    const res = await a.dispatchAssistance({
      incidentId: incident.id,
      boatId: incident.boatId,
      supportBoatId: form.supportBoatId,
      assignedManager: form.assignedManager,
      etaMinutes: +form.etaMinutes || 45,
      notes: form.notes,
    })
    if (onSuccess) onSuccess(res)
    onClose()
  }

  return (
    <Modal
      title={t(`Tuma Msaada · ${incident.ref}`, `Dispatch Assistance · ${incident.ref}`)}
      subtitle={t('Chagua boti ya msaada iliyosajiliwa na meneja msimamizi', 'Assign registered support vessel and response manager')}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <div className="space-y-3">
        <Field label={t('Boti ya Msaada (Support Boat)', 'Registered Support Boat')}>
          <select value={form.supportBoatId} onChange={e => setForm(f => ({ ...f, supportBoatId: e.target.value }))} className="input-field">
            {supportCandidates.map(b => (
              <option key={b.id} value={b.id}>
                {b.code || b.regNo} · {b.name} ({b.status})
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t('Meneja Msimamizi', 'Response Manager')}>
            <input type="text" value={form.assignedManager} onChange={e => setForm(f => ({ ...f, assignedManager: e.target.value }))} className="input-field" />
          </Field>
          <Field label={t('Makadirio ya Kufika (Dakika)', 'ETA (Minutes)')}>
            <input type="number" min="5" value={form.etaMinutes} onChange={e => setForm(f => ({ ...f, etaMinutes: e.target.value }))} className="input-field font-mono" />
          </Field>
        </div>
        <Field label={t('Maelekezo ya Msaada', 'Dispatch Instructions')}>
          <textarea rows={2} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className="input-field" />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">{t('Ghairi', 'Cancel')}</button>
          <button type="button" onClick={submit} className="btn-primary">
            <LifeBuoy size={15} /> {t('Thibitisha & Tuma Boti', 'Dispatch Support Boat')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 6. SHARED WORK ORDER MODAL (Maintenance, Boat Profile, Assistance)
// ═════════════════════════════════════════════════════════════════════════════
export function WorkOrderModal({ open, onClose, defaultBoatId = '', incidentId = '', incidentRef = '', assistanceId = '' }) {
  const { s, a, t } = useS()
  const boats = s?.boats || []
  const [form, setForm] = useState({
    boatId: defaultBoatId || boats[0]?.id || '',
    title: '',
    fault: '',
    mechanic: 'Fundi Rashidi (Mwanza Marine)',
    arrangement: 'Company-paid',
    partsCost: '45000',
    laborCost: '35000',
  })

  useEffect(() => {
    if (!open) return
    setForm({
      boatId: defaultBoatId || boats[0]?.id || '',
      title: incidentRef ? `Emergency Repair (${incidentRef})` : 'Outboard Engine Service',
      fault: '',
      mechanic: 'Fundi Rashidi (Mwanza Marine)',
      arrangement: 'Company-paid',
      partsCost: '45000',
      laborCost: '35000',
    })
  }, [open, defaultBoatId, incidentRef])

  if (!open) return null

  const submit = async () => {
    if (!form.boatId || !form.title.trim()) return
    const boat = boats.find(b => b.id === form.boatId)
    await a.addWorkOrder({
      boatId: form.boatId,
      supId: boat?.ownerId || 'company',
      incidentId,
      assistanceId,
      title: form.title,
      fault: form.fault,
      mechanic: form.mechanic,
      arrangement: form.arrangement,
      partsCost: +form.partsCost || 0,
      laborCost: +form.laborCost || 0,
      parts: [],
    })
    onClose()
  }

  return (
    <Modal
      title={t('Fungua Kazi ya Matengenezo', 'Log Maintenance Work Order')}
      subtitle={incidentRef ? t(`Imeunganishwa na ${incidentRef}`, `Linked to incident ${incidentRef}`) : t('Fomu moja rasmi ya matengenezo ya boti', 'Authoritative fleet maintenance record')}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <div className="space-y-3">
        <Field label={t('Boti', 'Boat')}>
          <select value={form.boatId} onChange={e => setForm(f => ({ ...f, boatId: e.target.value }))} className="input-field">
            {boats.map(b => <option key={b.id} value={b.id}>{b.code || b.regNo} · {b.name}</option>)}
          </select>
        </Field>
        <Field label={t('Kichwa cha Kazi', 'Work Order Title')}>
          <input type="text" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="input-field" />
        </Field>
        <Field label={t('Maelezo ya Hitilafu', 'Fault / Repair Notes')}>
          <input type="text" value={form.fault} onChange={e => setForm(f => ({ ...f, fault: e.target.value }))} className="input-field" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Gharama ya Vipuri (TZS)', 'Parts Cost (TZS)')}>
            <input type="number" value={form.partsCost} onChange={e => setForm(f => ({ ...f, partsCost: e.target.value }))} className="input-field font-mono" />
          </Field>
          <Field label={t('Ufundi (TZS)', 'Labor Cost (TZS)')}>
            <input type="number" value={form.laborCost} onChange={e => setForm(f => ({ ...f, laborCost: e.target.value }))} className="input-field font-mono" />
          </Field>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">{t('Ghairi', 'Cancel')}</button>
          <button type="button" onClick={submit} className="btn-primary">
            <Wrench size={15} /> {t('Hifadhi Kazi', 'Save Work Order')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
