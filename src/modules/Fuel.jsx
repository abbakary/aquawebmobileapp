import React, { useState, useEffect, useMemo } from 'react'
import {
  Fuel as FuelIcon,
  Plus,
  Search,
  Droplets,
  CreditCard,
  Receipt,
  CheckCircle2,
  Printer,
  Share2,
  DollarSign,
  User,
  Users,
  Ship,
  TrendingUp,
  ArrowDownRight,
  Check,
  ChevronRight,
  UserPlus,
  Gauge,
  Truck,
  BadgeCheck,
  ExternalLink,
  MapPin
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts'
import {
  useS,
  SITES,
  getAllLandingSites,
  tot,
  supFuelDebt,
  supAccountStatement,
  supPurchaseStatus
} from '../store'
import { Modal, Field, Badge, DetailModal, ViewBtn, f, tzs, fmtT } from '../ui'
import { useDevice } from '../device'
import DataTable, { TableCode, TableStack, TableViewBtn } from '../components/DataTable'
import FishermanAccountModal from '../components/FishermanAccountModal'

const CREW_ROLES = [
  { value: 'Crew', sw: 'Baharia / Mvuvi', en: 'Crew / Deckhand' },
  { value: 'Engine & Nets', sw: 'Fundi Injini & Nyavu', en: 'Engine & Nets' },
  { value: 'First Mate / Net Handler', sw: 'Msaidizi wa Nahodha / Mpiga Nyavu', en: 'First Mate / Net Handler' },
  { value: 'Boat Steersman / Navigator', sw: 'Mwelekezaji / Usukani', en: 'Boat Steersman / Navigator' },
  { value: 'Light Operator (Dagaa Night Fishing)', sw: 'Mhudumu wa Taa (Dagaa)', en: 'Light Operator (Dagaa)' },
  { value: 'Captain', sw: 'Nahodha (Captain)', en: 'Captain' },
]

const BOAT_TYPES = [
  'Planked Wooden Mashua (10m)',
  'FRP Insulated Catch Vessel (10m)',
  'Steel-Ribbed Chilled Mashua (12m)',
  'Rapid Support & Fuel Carrier (9m)',
  'Traditional Wooden Boat (Mtubwi)',
]

const ENGINE_SPECS = [
  'Yamaha 40HP Enduro 2-Stroke',
  'Yamaha 60HP High-Thrust',
  'Suzuki 50HP 4-Stroke',
  'Tohatsu 30HP',
  'Yamaha 15HP Outboard',
]

const DEFAULT_FUEL_SUPPLIERS = [
  'Lake Oil Ltd',
  'Oryx Energies Tanzania Ltd',
  'TotalEnergies Lake Zone Depot',
]

export default function Fuel({ go }) {
  const { s, a, t, spLabel, me, T } = useS()
  const { lowBandwidthMode } = useDevice()

  // Active view: 'issue' | 'accounts' | 'stock' | 'purchases' | 'settlements' | 'reports'
  const [activeView, setActiveView] = useState('issue')
  const [search, setSearch] = useState('')
  const [accountSearch, setAccountSearch] = useState('')
  const [filterType, setFilterType] = useState('All')
  const [reportPeriod, setReportPeriod] = useState('This Month')

  // Modals
  const [issueStep, setIssueStep] = useState(1) // 1: Details, 2: Payment, 3: Receipt
  const [issueModalOpen, setIssueModalOpen] = useState(false)
  const [receiptRecord, setReceiptRecord] = useState(null)
  const [createAccountModal, setCreateAccountModal] = useState(false)
  const [selectedFisherman, setSelectedFisherman] = useState(null)
  const [fishermanTab, setFishermanTab] = useState('crew') // 'crew' | 'activity' | 'fuel' | 'fish' | 'settlements'
  const [fullAccountTarget, setFullAccountTarget] = useState(null)
  const [newCrewModal, setNewCrewModal] = useState(false)
  const [selectedBoatForCrew, setSelectedBoatForCrew] = useState(null)
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false)
  const [settlementModalOpen, setSettlementModalOpen] = useState(false)
  const [marginModalOpen, setMarginModalOpen] = useState(false)
  const [viewTank, setViewTank] = useState(null)
  const [viewFuelPurchase, setViewFuelPurchase] = useState(null)
  const [viewSettlement, setViewSettlement] = useState(null)

  const tanks = s.fuelTanks || []
  const issues = s.fuelIssues || []
  const boats = s.boats || []
  const suppliers = s.suppliers || []
  const purchases = s.fuelPurchases || []
  const settlements = s.settlements || []
  const crewAssignments = s.boatCrewAssignments || []

  const allLandingSites = useMemo(() => getAllLandingSites(s, T), [s, T])

  const fuelSupplierOptions = useMemo(() => {
    const seen = new Set()
    const list = []
    ;[...DEFAULT_FUEL_SUPPLIERS, ...purchases.map(p => p.supName)].forEach(name => {
      const clean = String(name || '').trim()
      if (!clean) return
      const key = clean.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        list.push(clean)
      }
    })
    return list
  }, [purchases])

  // Helper: unified boat lookup & merged crew list for any fisherman/boat
  const getBoatForSupplier = sup => {
    if (!sup) return null
    return (
      boats.find(b => b.ownerId === sup.id || b.captainId === sup.id) ||
      boats.find(b => (sup.boat || '').toLowerCase().includes((b.code || '').toLowerCase()) && b.code) ||
      boats.find(b => (sup.boat || '').toLowerCase().includes((b.name || '').toLowerCase()) && b.name) ||
      null
    )
  }

  const getMergedBoatCrew = boat => {
    if (!boat) return []
    const seen = new Set()
    const merged = []
    const pushMember = item => {
      const name = String(item?.name || item?.fishermanName || '').trim()
      if (!name) return
      const key = name.toLowerCase()
      if (seen.has(key)) return
      seen.add(key)
      merged.push({
        name,
        role: item?.role || item?.position || 'Crew',
        phone: item?.phone || '',
        nida: item?.nida || '',
        status: item?.status || 'Active',
      })
    }
    ;(boat.crewMembers || []).forEach(pushMember)
    crewAssignments
      .filter(ca => ca.boatId === boat.id && ca.status !== 'Ended')
      .forEach(pushMember)
    return merged
  }

  // Top Metrics
  const totalCreditDebt = suppliers.reduce((sum, sup) => sum + supFuelDebt(s, sup.id), 0)
  const totalLitresDispensed = issues.reduce((sum, x) => sum + (+x.litres || 0), 0)
  const totalFuelRevenue = issues.reduce((sum, x) => sum + (+x.total || 0), 0)

  const petrolIssues = issues.filter(x => x.fuel === 'Petrol')
  const dieselIssues = issues.filter(x => x.fuel === 'Diesel')
  const petrolLitresIssued = petrolIssues.reduce((sum, x) => sum + (+x.litres || 0), 0)
  const dieselLitresIssued = dieselIssues.reduce((sum, x) => sum + (+x.litres || 0), 0)
  const petrolTankRef = tanks.find(tk => tk.fuel === 'Petrol')
  const dieselTankRef = tanks.find(tk => tk.fuel === 'Diesel')
  const petrolBuyPrice = +petrolTankRef?.buyPrice || 2850
  const petrolSellPrice = +petrolTankRef?.sellPrice || 3200
  const dieselBuyPrice = +dieselTankRef?.buyPrice || 2950
  const dieselSellPrice = +dieselTankRef?.sellPrice || 3350
  const petrolSpread = Math.max(0, petrolSellPrice - petrolBuyPrice)
  const dieselSpread = Math.max(0, dieselSellPrice - dieselBuyPrice)
  const petrolMargin = petrolLitresIssued * petrolSpread
  const dieselMargin = dieselLitresIssued * dieselSpread
  const totalMargin = petrolMargin + dieselMargin
  const marginPct = totalFuelRevenue > 0 ? ((totalMargin / totalFuelRevenue) * 100).toFixed(1) : '0.0'

  // Tank Totals
  const totalPetrolStock = tanks.filter(tk => tk.fuel === 'Petrol').reduce((sum, tk) => sum + (+tk.current || 0), 0)
  const totalPetrolCapacity = tanks.filter(tk => tk.fuel === 'Petrol').reduce((sum, tk) => sum + (+tk.capacity || 0), 0)
  const petrolPct = totalPetrolCapacity > 0 ? Math.round((totalPetrolStock / totalPetrolCapacity) * 100) : 0

  const totalDieselStock = tanks.filter(tk => tk.fuel === 'Diesel').reduce((sum, tk) => sum + (+tk.current || 0), 0)
  const totalDieselCapacity = tanks.filter(tk => tk.fuel === 'Diesel').reduce((sum, tk) => sum + (+tk.capacity || 0), 0)
  const dieselPct = totalDieselCapacity > 0 ? Math.round((totalDieselStock / totalDieselCapacity) * 100) : 0

  // Issue Fuel Form State
  const [issueForm, setIssueForm] = useState({
    supId: suppliers[0]?.id || '',
    boatId: boats[0]?.id || '',
    tankId: tanks[0]?.id || '',
    fuel: tanks[0]?.fuel || 'Petrol',
    litres: '100',
    price: String(tanks[0]?.sellPrice || 3200),
    paid: '0',
    arrangement: 'Partial',
    notes: '',
  })

  const openIssueModal = (prefill = {}) => {
    const supId = prefill.supId || suppliers[0]?.id || ''
    const matchedBoat = prefill.boatId
      ? boats.find(b => b.id === prefill.boatId)
      : boats.find(b => b.ownerId === supId || b.captainId === supId) || boats[0]
    const tk = tanks.find(x => x.id === prefill.tankId) || tanks[0]
    setIssueForm({
      supId,
      boatId: matchedBoat?.id || '',
      tankId: tk?.id || '',
      fuel: tk?.fuel || 'Petrol',
      litres: prefill.litres || '100',
      price: String(tk?.sellPrice || 3200),
      paid: prefill.paid ?? '100000',
      arrangement: prefill.arrangement || 'Partial',
      notes: prefill.notes || '',
    })
    setIssueStep(1)
    setIssueModalOpen(true)
  }

  // Operator Onboarding Form State (supports Existing/New Fisherman, Existing/New BMU Site, Existing/New Boat)
  const buildEmptyOperatorForm = () => ({
    supMode: 'new', // 'new' | 'existing'
    existingSupId: suppliers[0]?.id || '',
    name: '',
    phone: '',
    nida: '',
    siteMode: 'existing', // 'existing' | 'new'
    site: allLandingSites[0] || SITES[0],
    newSiteName: '',
    cat: 'Company-managed Fishermen',
    creditLimit: '2500000',
    boatMode: 'new', // 'new' | 'existing'
    existingBoatId: boats[0]?.id || '',
    boatName: '',
    boatCode: `MT-${String(boats.length + 12).padStart(3, '0')}`,
    boatReg: `TZ-MWZ-${String(boats.length + 12).padStart(3, '0')}`,
    ownerType: 'Company-managed',
    engine: ENGINE_SPECS[0],
    boatType: BOAT_TYPES[0],
    tankCapacity: '150',
    fishBoxCapacity: '1500',
    crewMembers: [
      { name: '', role: 'Crew', phone: '', nida: '' },
    ],
  })

  const [operatorForm, setOperatorForm] = useState(buildEmptyOperatorForm)

  const openCreateAccountModal = () => {
    setOperatorForm(buildEmptyOperatorForm())
    setCreateAccountModal(true)
  }

  useEffect(() => {
    const applySubTab = sub => {
      if (sub && ['issue', 'accounts', 'stock', 'purchases', 'settlements', 'reports'].includes(sub)) {
        setActiveView(sub)
      }
    }
    try {
      const pending = JSON.parse(sessionStorage.getItem('ft_subtab') || 'null')
      if (pending?.tab === 'fuel') {
        applySubTab(pending.subTab)
        sessionStorage.removeItem('ft_subtab')
      }
    } catch {}
    const onSubTab = e => {
      if (e.detail?.tab === 'fuel') applySubTab(e.detail.subTab)
    }
    const onQuickAdd = e => {
      if (e.detail?.tab !== 'fuel') return
      openIssueModal()
    }
    window.addEventListener('aquacatch:subtab', onSubTab)
    window.addEventListener('aquacatch:quick-add', onQuickAdd)
    return () => {
      window.removeEventListener('aquacatch:subtab', onSubTab)
      window.removeEventListener('aquacatch:quick-add', onQuickAdd)
    }
  }, [suppliers.length, boats.length, tanks.length])

  // Selected Fisherman details in issue modal
  const selectedSupObj = suppliers.find(x => x.id === issueForm.supId) || suppliers[0]
  const selectedBoatObj = boats.find(b => b.id === issueForm.boatId) || getBoatForSupplier(selectedSupObj) || boats[0]
  const selectedTankObj = tanks.find(tk => tk.id === issueForm.tankId) || tanks[0]

  const issueTotal = (+issueForm.litres || 0) * (+issueForm.price || 3200)
  const issuePaid = issueForm.arrangement === 'Cash'
    ? issueTotal
    : issueForm.arrangement === 'By Fish Delivery' || issueForm.arrangement === 'End of Season'
      ? 0
      : Math.min(+issueForm.paid || 0, issueTotal)
  const issueOutstanding = Math.max(0, issueTotal - issuePaid)

  const handleIssueSupChange = supId => {
    const sup = suppliers.find(x => x.id === supId)
    const matchedBoat = getBoatForSupplier(sup)
    setIssueForm(prev => ({
      ...prev,
      supId,
      boatId: matchedBoat ? matchedBoat.id : prev.boatId,
    }))
  }

  const handleIssueBoatChange = boatId => {
    const b = boats.find(x => x.id === boatId)
    setIssueForm(prev => ({
      ...prev,
      boatId,
      supId: b?.captainId || b?.ownerId || prev.supId,
    }))
  }

  const handleIssueTankChange = tankId => {
    const tk = tanks.find(x => x.id === tankId)
    setIssueForm(prev => ({
      ...prev,
      tankId,
      fuel: tk?.fuel || 'Petrol',
      price: String(tk?.sellPrice || 3200),
    }))
  }

  const submitIssueFuel = async () => {
    const receiptNo = 'FUEL-' + String(Math.floor(1000 + Math.random() * 9000))
    await a.issueFuel({
      no: receiptNo,
      supId: issueForm.supId,
      boatId: selectedBoatObj?.id || '',
      boatReg: selectedBoatObj?.regNo || selectedBoatObj?.code || '',
      tankId: issueForm.tankId,
      fuel: issueForm.fuel,
      litres: +issueForm.litres,
      price: +issueForm.price,
      paid: issuePaid,
      arrangement: issueForm.arrangement,
      notes: issueForm.notes,
    })

    const generatedReceipt = {
      no: receiptNo,
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      supId: issueForm.supId,
      supName: selectedSupObj?.name || 'Fisherman',
      supNo: selectedSupObj?.no || '—',
      boatReg: selectedBoatObj?.regNo || selectedBoatObj?.code || '—',
      boatName: selectedBoatObj?.name || '—',
      fuel: issueForm.fuel,
      litres: +issueForm.litres,
      price: +issueForm.price,
      total: issueTotal,
      paid: issuePaid,
      balance: issueOutstanding,
      arrangement: issueForm.arrangement,
      issuedBy: me?.name || t('Afisa wa Mafuta', 'Fuel Officer'),
    }

    setReceiptRecord(generatedReceipt)
    setIssueStep(3)
  }

  // Operator Form handlers
  const handleSelectExistingSupplier = supId => {
    const sup = suppliers.find(x => x.id === supId)
    if (!sup) {
      setOperatorForm(prev => ({ ...prev, existingSupId: supId }))
      return
    }
    const linkedBoat = getBoatForSupplier(sup)
    const siteIsKnown = allLandingSites.some(st => st.toLowerCase() === String(sup.site || '').toLowerCase())
    setOperatorForm(prev => ({
      ...prev,
      existingSupId: sup.id,
      name: sup.name || '',
      phone: sup.phone || '',
      nida: sup.nida || '',
      siteMode: sup.site && !siteIsKnown ? 'new' : 'existing',
      site: sup.site && siteIsKnown ? sup.site : (allLandingSites[0] || SITES[0]),
      newSiteName: sup.site && !siteIsKnown ? sup.site : '',
      cat: sup.cat || 'Company-managed Fishermen',
      creditLimit: String(sup.creditLimit || 2500000),
      ...(linkedBoat
        ? {
            boatMode: 'existing',
            existingBoatId: linkedBoat.id,
            boatName: linkedBoat.name || '',
            boatCode: linkedBoat.code || '',
            boatReg: linkedBoat.regNo || '',
            engine: linkedBoat.engine || ENGINE_SPECS[0],
            boatType: linkedBoat.boatType || BOAT_TYPES[0],
            ownerType: linkedBoat.ownerType || 'Company-managed',
            tankCapacity: String(linkedBoat.fuelTankCapacityL || 150),
            fishBoxCapacity: String(linkedBoat.capacityKg || 1500),
          }
        : {}),
    }))
  }

  const handleSelectExistingBoat = boatId => {
    const b = boats.find(x => x.id === boatId)
    if (!b) {
      setOperatorForm(prev => ({ ...prev, existingBoatId: boatId }))
      return
    }
    setOperatorForm(prev => ({
      ...prev,
      existingBoatId: b.id,
      boatName: b.name || '',
      boatCode: b.code || '',
      boatReg: b.regNo || '',
      engine: b.engine || ENGINE_SPECS[0],
      boatType: b.boatType || BOAT_TYPES[0],
      ownerType: b.ownerType || 'Company-managed',
      tankCapacity: String(b.fuelTankCapacityL || 150),
      fishBoxCapacity: String(b.capacityKg || 1500),
    }))
  }

  const handleAddCrewInput = () => {
    setOperatorForm(prev => ({
      ...prev,
      crewMembers: [
        ...prev.crewMembers,
        { name: '', role: 'Crew', phone: '', nida: '' },
      ],
    }))
  }

  const handleUpdateCrewField = (idx, field, val) => {
    setOperatorForm(prev => {
      const nextCrew = prev.crewMembers.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
      return { ...prev, crewMembers: nextCrew }
    })
  }

  const handleRemoveCrewInput = idx => {
    setOperatorForm(prev => ({
      ...prev,
      crewMembers: prev.crewMembers.filter((_, i) => i !== idx),
    }))
  }

  const resolvedSite = operatorForm.siteMode === 'new'
    ? operatorForm.newSiteName.trim()
    : operatorForm.site

  const canSubmitOperator =
    Boolean(operatorForm.name.trim()) &&
    Boolean(resolvedSite) &&
    (operatorForm.boatMode === 'existing'
      ? Boolean(operatorForm.existingBoatId)
      : Boolean(operatorForm.boatName.trim()))

  const submitOperatorCreateAccount = async () => {
    if (!canSubmitOperator) return
    const validCrew = operatorForm.crewMembers.filter(c => String(c.name || '').trim().length > 0)
    const selectedBoat = operatorForm.boatMode === 'existing'
      ? boats.find(b => b.id === operatorForm.existingBoatId)
      : null

    await a.createFishermanAccount({
      existingSupId: operatorForm.supMode === 'existing' ? operatorForm.existingSupId : '',
      existingBoatId: operatorForm.boatMode === 'existing' ? operatorForm.existingBoatId : '',
      name: operatorForm.name.trim(),
      phone: operatorForm.phone.trim() || '0754 000 000',
      nida: operatorForm.nida.trim(),
      site: resolvedSite || SITES[0],
      cat: operatorForm.cat,
      source_type: String(operatorForm.cat || '').toLowerCase().includes('independent') ? 'independent' : 'internal',
      creditLimit: +operatorForm.creditLimit || 2000000,
      boatName: selectedBoat ? selectedBoat.name : operatorForm.boatName.trim(),
      boatCode: selectedBoat ? selectedBoat.code : operatorForm.boatCode.trim(),
      boatReg: selectedBoat ? selectedBoat.regNo : (operatorForm.boatReg.trim() || ('TZ-' + Math.floor(100 + Math.random() * 899))),
      ownerType: selectedBoat ? selectedBoat.ownerType : operatorForm.ownerType,
      engine: selectedBoat ? selectedBoat.engine : operatorForm.engine,
      boatType: selectedBoat ? selectedBoat.boatType : operatorForm.boatType,
      tankCapacity: selectedBoat ? selectedBoat.fuelTankCapacityL : (+operatorForm.tankCapacity || 150),
      fishBoxCapacity: selectedBoat ? selectedBoat.capacityKg : (+operatorForm.fishBoxCapacity || 1500),
      crewMembers: validCrew,
    })
    setCreateAccountModal(false)
    setActiveView('accounts')
  }

  // Add Crew Member to an Existing Boat
  const [newCrew, setNewCrew] = useState({ name: '', role: 'Crew', phone: '', nida: '', kin: '' })
  const openAddCrewModal = (boatObj, supObj) => {
    if (!boatObj) return
    setSelectedBoatForCrew(boatObj)
    setSelectedFisherman(supObj)
    setNewCrew({ name: '', role: 'Crew', phone: '', nida: '', kin: '' })
    setNewCrewModal(true)
  }

  const submitAddCrewToExistingBoat = () => {
    if (!newCrew.name.trim() || !selectedBoatForCrew) return
    const existing = selectedBoatForCrew.crewMembers || []
    const added = { ...newCrew, name: newCrew.name.trim(), active: true }
    const updated = [...existing, added]
    a.updateBoatCrew(selectedBoatForCrew.id, updated, added)
    setSelectedBoatForCrew(prev => ({ ...prev, crewMembers: updated }))
    setNewCrewModal(false)
  }

  // Fuel Purchase Form State
  const [purchaseForm, setPurchaseForm] = useState({
    supMode: 'existing',
    supName: fuelSupplierOptions[0] || 'Lake Oil Ltd',
    newSupName: '',
    tankId: tanks[0]?.id || 'tank_main_petrol',
    date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    fuel: tanks[0]?.fuel || 'Petrol',
    litres: '5000',
    costPerL: String(tanks[0]?.buyPrice || 2900),
    sellPrice: String(tanks[0]?.sellPrice || 3200),
    status: 'Paid',
    docRef: 'DN-' + String(Math.floor(1000 + Math.random() * 8999)) + '.pdf',
  })

  const openPurchaseModal = () => {
    const tk = tanks[0]
    setPurchaseForm({
      supMode: 'existing',
      supName: fuelSupplierOptions[0] || 'Lake Oil Ltd',
      newSupName: '',
      tankId: tk?.id || '',
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      fuel: tk?.fuel || 'Petrol',
      litres: '5000',
      costPerL: String(tk?.buyPrice || 2900),
      sellPrice: String(tk?.sellPrice || 3200),
      status: 'Paid',
      docRef: 'DN-' + String(Math.floor(1000 + Math.random() * 8999)) + '.pdf',
    })
    setPurchaseModalOpen(true)
  }

  const submitFuelPurchase = () => {
    const finalSupName = purchaseForm.supMode === 'new' ? purchaseForm.newSupName.trim() : purchaseForm.supName
    if (!finalSupName || !purchaseForm.tankId || !(+purchaseForm.litres > 0)) return
    a.receiveFuel({
      tankId: purchaseForm.tankId,
      supName: finalSupName,
      litres: +purchaseForm.litres,
      costPerL: +purchaseForm.costPerL,
      sellPrice: +purchaseForm.sellPrice,
      docRef: purchaseForm.docRef,
      fuel: purchaseForm.fuel,
    })
    setPurchaseModalOpen(false)
    setActiveView('stock')
  }

  // Cross Settlement Form State
  const samplePurchases = useMemo(
    () => (s.batches || []).filter(b => b.st === 'accepted' || b.st === 'pending'),
    [s.batches]
  )
  const [selectedPurId, setSelectedPurId] = useState(samplePurchases[0]?.id || '')

  const openSettlementModal = () => {
    const firstOpen = samplePurchases.find(b => {
      const stRows = supPurchaseStatus(s, b.sup)
      const row = stRows.find(r => r.batch.id === b.id)
      return row ? row.balance > 0 : true
    }) || samplePurchases[0]
    setSelectedPurId(firstOpen?.id || '')
    setSettlementModalOpen(true)
  }

  const selectedBatch = samplePurchases.find(b => b.id === selectedPurId) || samplePurchases[0]
  const settleSup = suppliers.find(x => x.id === selectedBatch?.sup) || null
  const settleFuelDebt = settleSup ? supFuelDebt(s, settleSup.id) : 0
  const settleRow = settleSup && selectedBatch
    ? supPurchaseStatus(s, settleSup.id).find(r => r.batch.id === selectedBatch.id)
    : null
  const settleFishValue = selectedBatch ? tot(selectedBatch) : 0
  const settlePaid = settleRow ? settleRow.paid : 0
  const settleOutstanding = settleRow ? settleRow.balance : settleFishValue
  const settleDeduction = Math.min(settleFuelDebt, settleOutstanding)
  const settlePayNow = Math.max(0, settleOutstanding - settleDeduction)
  const settleCanSubmit = Boolean(selectedBatch && settleSup && settleOutstanding > 0 && (settleDeduction > 0 || settlePayNow > 0))

  const submitCrossSettlement = () => {
    if (!settleCanSubmit) return
    a.settleFisherman({
      purId: selectedBatch.pur,
      supId: settleSup.id,
      fishTotal: settleFishValue,
      fuelDeducted: settleDeduction,
      maintDeducted: 0,
      payNow: settlePayNow,
      method: 'M-Pesa (Mobile Money)',
      notes: `Recovered fuel debt TZS ${settleDeduction} from catch purchase ${selectedBatch.pur}`,
    })
    setSettlementModalOpen(false)
    setActiveView('settlements')
  }

  // Filtered Issues & Accounts
  const filteredIssues = useMemo(() => {
    const q = search.trim().toLowerCase()
    return issues.filter(it => {
      const sup = suppliers.find(x => x.id === it.supId)
      const boat = boats.find(b => b.id === it.boatId)
      const matchQ =
        !q ||
        (it.no || '').toLowerCase().includes(q) ||
        (it.boatReg || boat?.code || boat?.regNo || '').toLowerCase().includes(q) ||
        (boat?.name || '').toLowerCase().includes(q) ||
        (sup?.name || '').toLowerCase().includes(q)
      const matchF = filterType === 'All' || it.arrangement === filterType
      return matchQ && matchF
    })
  }, [issues, suppliers, boats, search, filterType])

  const filteredSuppliers = useMemo(() => {
    const q = accountSearch.trim().toLowerCase()
    if (!q) return suppliers
    return suppliers.filter(sup => {
      const boat = getBoatForSupplier(sup)
      return (
        (sup.name || '').toLowerCase().includes(q) ||
        (sup.no || '').toLowerCase().includes(q) ||
        (sup.phone || '').toLowerCase().includes(q) ||
        (sup.site || '').toLowerCase().includes(q) ||
        (boat?.name || '').toLowerCase().includes(q) ||
        (boat?.code || '').toLowerCase().includes(q) ||
        (boat?.regNo || '').toLowerCase().includes(q)
      )
    })
  }, [suppliers, boats, accountSearch])

  // Chart Data: Fuel Trend grouped cleanly with live baseline
  const fuelTrendData = useMemo(() => {
    const base = [
      { name: 'W1', petrol: 2400, diesel: 1500 },
      { name: 'W2', petrol: 2900, diesel: 1950 },
      { name: 'W3', petrol: 3100, diesel: 1750 },
      { name: 'W4', petrol: Math.max(1200, petrolLitresIssued), diesel: Math.max(900, dieselLitresIssued) },
    ]
    if (reportPeriod === 'Last 3 Months') {
      return [
        { name: t('Mwezi 1', 'M1'), petrol: 9800, diesel: 6400 },
        { name: t('Mwezi 2', 'M2'), petrol: 11200, diesel: 7100 },
        { name: t('Sasa', 'Now'), petrol: Math.max(2400, petrolLitresIssued + 8400), diesel: Math.max(1800, dieselLitresIssued + 5200) },
      ]
    }
    return base
  }, [petrolLitresIssued, dieselLitresIssued, reportPeriod, t])

  const navTabs = [
    {
      id: 'issue',
      mobileLabel: t('Mafuta ya Leo', 'Daily Fuel'),
      label: t('Mafuta ya Kila Siku', 'Daily Fuel Issues'),
      count: issues.length,
      icon: FuelIcon,
      color: 'text-emerald-700',
    },
    {
      id: 'accounts',
      mobileLabel: t('Wavuvi & Boti', 'Boats & Crew'),
      label: t('Akaunti za Wavuvi & Mabaharia', 'Fisherman Accounts & Crews'),
      count: suppliers.length,
      icon: Users,
      color: 'text-blue-700',
    },
    {
      id: 'stock',
      mobileLabel: t('Stoo & Matanki', 'Tanks'),
      label: t('Stoo & Matanki ya Mafuta', 'Fuel Stock & Tanks'),
      count: `${tanks.length}`,
      icon: Gauge,
      color: 'text-cyan-700',
    },
    {
      id: 'purchases',
      mobileLabel: t('Manunuzi', 'Purchases'),
      label: t('Manunuzi ya Mafuta', 'Supplier Fuel Purchases'),
      count: purchases.length,
      icon: Truck,
      color: 'text-purple-700',
    },
    {
      id: 'settlements',
      mobileLabel: t('Makato ya Samaki', 'Settlements'),
      label: t('Makato ya Samaki & Mafuta', 'Catch & Fuel Settlements'),
      count: settlements.length,
      icon: ArrowDownRight,
      color: 'text-amber-700',
    },
    {
      id: 'reports',
      mobileLabel: t('Ripoti & Faida', 'Reports'),
      label: t('Ripoti & Faida ya Mafuta', 'Reports & Margin Analytics'),
      count: 'BI',
      icon: TrendingUp,
      color: 'text-rose-700',
    },
  ]

  return (
    <div className="page-body">
      {/* 1. MOBILE DEEP-NAVY FUEL SUMMARY & QUICK ACTIONS (< md) */}
      <div className="md:hidden rounded-2xl bg-gradient-to-br from-[#052d56] to-[#0b3a8c] text-white p-4 shadow-md flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 block leading-tight break-words">
              {t('KITUO CHA MAFUTA · MWALO', 'DOCK DISPENSARY')}
            </span>
            <h2 className="text-base font-extrabold text-white m-0 mt-0.5 leading-snug break-words">
              {t('Mafuta & Mikopo ya Wavuvi', 'Fishing Fuel & Credit')}
            </h2>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold shrink-0">
            {t('Pampu Hai', 'Pumps Live')}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="min-w-0 rounded-xl bg-white/10 p-2.5 border border-white/10">
            <span className="text-[10px] text-amber-300 font-semibold block leading-tight break-words">{t('Petroli', 'Petrol')}</span>
            <b className="font-mono text-xs text-white block leading-tight break-words tabular-nums">{f(totalPetrolStock)} L</b>
            <span className="text-[10px] text-sky-200 block leading-tight">{petrolPct}%</span>
          </div>
          <div className="min-w-0 rounded-xl bg-white/10 p-2.5 border border-white/10">
            <span className="text-[10px] text-sky-300 font-semibold block leading-tight break-words">{t('Dizeli', 'Diesel')}</span>
            <b className="font-mono text-xs text-white block leading-tight break-words tabular-nums">{f(totalDieselStock)} L</b>
            <span className="text-[10px] text-sky-200 block leading-tight">{dieselPct}%</span>
          </div>
          <div className="min-w-0 rounded-xl bg-white/10 p-2.5 border border-white/10">
            <span className="text-[10px] text-rose-300 font-semibold block leading-tight break-words">{t('Deni', 'Debt')}</span>
            <b className="font-mono text-[11px] text-rose-200 block leading-tight break-words tabular-nums">{tzs(totalCreditDebt)}</b>
            <span className="text-[10px] text-sky-200 block leading-tight break-words">{suppliers.length} {t('akaunti', 'accts')}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => openIssueModal()}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#18b8b2] hover:bg-[#139c97] text-white font-bold text-xs flex items-center justify-center text-center leading-tight gap-1.5"
          >
            <FuelIcon size={14} className="shrink-0" /> <span>{t('Toa Mafuta', 'Issue Fuel')}</span>
          </button>
          <button
            type="button"
            onClick={openCreateAccountModal}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center justify-center text-center leading-tight gap-1.5"
          >
            <UserPlus size={14} className="shrink-0" /> <span>{t('Sajili Boti', 'Onboard Boat')}</span>
          </button>
          <button
            type="button"
            onClick={openPurchaseModal}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs flex items-center justify-center text-center leading-tight gap-1.5"
          >
            <Truck size={14} className="shrink-0" /> <span>{t('Jaza Tanki', 'Restock')}</span>
          </button>
          <button
            type="button"
            onClick={openSettlementModal}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-amber-500/90 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center text-center leading-tight gap-1.5"
          >
            <ArrowDownRight size={14} className="shrink-0" /> <span>{t('Kata Samaki', 'Settle Catch')}</span>
          </button>
        </div>
      </div>

      {/* 1B. DESKTOP HERO DOCK BANNER WITH INTEGRATED LIVE STATS & QUICK CTAs */}
      <div className="hidden md:block relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-700/60 shadow-md min-h-[208px]">
        {!lowBandwidthMode && (
          <img
            src="/photos/scale-dock.png"
            alt="Fishing Boat Dock & Fuel Dispensary"
            loading="lazy"
            decoding="async"
            className="w-full h-52 object-cover object-center"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/75 to-slate-900/50 p-5 flex flex-col justify-between gap-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded bg-blue-600/90 text-white font-mono text-[11px] font-bold uppercase tracking-wider backdrop-blur-sm">
                  {t('BIASHARA YA ZIWA · KITUO CHA MAFUTA', 'LAKE COMMERCE · DOCK DISPENSARY')}
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/80 text-white text-[11px] font-semibold backdrop-blur-sm inline-flex items-center gap-1">
                  <Check size={12} /> {t('Pampu Zinafanya Kazi', 'Pumps Operational')}
                </span>
              </div>
              <h1 className="text-xl lg:text-2xl font-black text-white tracking-tight mt-1.5 mb-0.5 drop-shadow">
                {t('Mafuta ya Uvuvi & Mikopo ya Wavuvi', 'Fishing Fuel & Fisherman Credit Management')}
              </h1>
              <p className="text-xs lg:text-sm text-slate-200 max-w-2xl m-0 drop-shadow-sm">
                {t(
                  'Simamia usambazaji wa mafuta, daftari la mikopo ya wavuvi, orodha ya manahodha na mabaharia, na makato ya samaki.',
                  'Manage fuel supply, fisherman credit ledgers, captain & vessel crew rosters, and automated catch offset settlements.'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openIssueModal()}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg transition inline-flex items-center gap-1.5"
              >
                <FuelIcon size={14} /> {t('Toa Mafuta (Leo)', 'Issue Fuel (Daily)')}
              </button>
              <button
                type="button"
                onClick={openCreateAccountModal}
                className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition inline-flex items-center gap-1.5"
              >
                <UserPlus size={14} /> {t('Sajili Mvuvi & Boti', 'Onboard Fisherman & Boat')}
              </button>
              <button
                type="button"
                onClick={openPurchaseModal}
                className="px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-100 border border-white/20 font-semibold text-xs backdrop-blur-sm transition inline-flex items-center gap-1.5"
              >
                <Truck size={14} /> {t('Mzigo wa Mafuta', 'Supplier Delivery')}
              </button>
              <button
                type="button"
                onClick={openSettlementModal}
                className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-md transition inline-flex items-center gap-1.5"
              >
                <ArrowDownRight size={14} /> {t('Kata Deni kwa Samaki', 'Settle Catch')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-white/10 text-xs">
            <div className="bg-black/40 backdrop-blur-sm rounded-lg px-3 py-1.5 border border-white/10 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-amber-300 font-bold uppercase tracking-wider block">{t('Stoo ya Petroli', 'Petrol Stock')}</span>
                <span className="text-white font-mono font-bold text-sm tabular-nums">{f(totalPetrolStock)} L <span className="text-slate-400 font-normal">({petrolPct}%)</span></span>
              </div>
              <FuelIcon size={16} className="text-amber-400" />
            </div>

            <div className="bg-black/40 backdrop-blur-sm rounded-lg px-3 py-1.5 border border-white/10 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-blue-300 font-bold uppercase tracking-wider block">{t('Stoo ya Dizeli', 'Diesel Stock')}</span>
                <span className="text-white font-mono font-bold text-sm tabular-nums">{f(totalDieselStock)} L <span className="text-slate-400 font-normal">({dieselPct}%)</span></span>
              </div>
              <Droplets size={16} className="text-blue-400" />
            </div>

            <div className="bg-black/40 backdrop-blur-sm rounded-lg px-3 py-1.5 border border-white/10 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-red-300 font-bold uppercase tracking-wider block">{t('Deni la Wavuvi', 'Fishermen Debt')}</span>
                <span className="text-red-200 font-mono font-bold text-sm tabular-nums">{tzs(totalCreditDebt)}</span>
              </div>
              <CreditCard size={16} className="text-red-400" />
            </div>
          </div>
        </div>
      </div>

      {/* 2. BALANCED RESPONSIVE NAVIGATION TABS (2x3 Grid on Mobile, Wrapped Pills on Desktop) */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200 p-1.5 shadow-sm grid grid-cols-2 gap-1.5">
        {navTabs.map(tab => {
          const Icon = tab.icon
          const isActive = activeView === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`min-h-[42px] px-2.5 py-2 rounded-xl text-[11.5px] font-bold transition flex items-center justify-between gap-1.5 ${
                isActive
                  ? 'bg-[#052d56] text-white shadow-sm'
                  : 'bg-slate-50/70 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0 text-left">
                <Icon size={14} className={`shrink-0 ${isActive ? 'text-sky-300' : tab.color}`} />
                <span className="leading-tight break-words">{tab.mobileLabel}</span>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                  isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border border-slate-200/80'
                }`}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      <div className="hidden md:flex flex-wrap items-center gap-1.5 bg-white rounded-xl border border-slate-200 p-1.5 shadow-sm">
        {navTabs.map(tab => {
          const Icon = tab.icon
          const isActive = activeView === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                isActive
                  ? 'bg-[#052d56] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon size={15} className={isActive ? 'text-white' : tab.color} />
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* 3. ACTIVE VIEW CONTENT */}

      {/* VIEW: DAILY FUEL ISSUES */}
      {activeView === 'issue' && (
        <div className="flex flex-col gap-3">
          <div className="flex md:hidden flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="relative flex-1 w-full">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder={t('Tafuta kwa risiti (FUEL-...), boti, au mvuvi...', 'Search by receipt # (FUEL-...), boat, or fisherman...')}
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="input-field !pl-10 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto">
              {['All', 'Cash', 'Partial', 'By Fish Delivery', 'End of Season'].map(arr => (
                <button
                  key={arr}
                  type="button"
                  onClick={() => setFilterType(arr)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-full sm:rounded-lg text-xs font-semibold whitespace-nowrap transition border ${
                    filterType === arr
                      ? 'bg-[#052d56] text-white border-[#052d56]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {arr === 'All'
                    ? t('Zote', 'All')
                    : arr === 'Cash'
                    ? t('Taslimu', 'Cash')
                    : arr === 'Partial'
                    ? t('Nusu', 'Partial')
                    : arr === 'By Fish Delivery'
                    ? t('Kwa Samaki', 'By Fish Delivery')
                    : t('Mwisho wa Msimu', 'End of Season')}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Daily Fuel Issues Cards (< md) */}
          <div className="md:hidden flex flex-col gap-2.5">
            {filteredIssues.map(item => {
              const sup = suppliers.find(x => x.id === item.supId)
              const boat = boats.find(b => b.id === item.boatId)
              return (
                <div
                  key={item.id}
                  className="mobile-card flex flex-col gap-2 cursor-pointer active:scale-[0.99] transition"
                  onClick={() => {
                    setReceiptRecord({
                      ...item,
                      supName: sup?.name || item.supId,
                      supNo: sup?.no || '—',
                      boatReg: item.boatReg || boat?.regNo || boat?.code || '—',
                      boatName: boat?.name || '—',
                    })
                    setIssueStep(3)
                    setIssueModalOpen(true)
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <b className="text-sm text-slate-900 block leading-snug break-words">{sup?.name || item.supId}</b>
                      <span className="text-[11px] font-mono text-blue-800 block leading-snug break-words">
                        {item.no} · {item.boatReg || boat?.code || boat?.regNo || '—'}
                      </span>
                      <span className="text-[11px] text-slate-500 block">
                        {item.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel')} · {f(item.litres)} L · {item.date}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <b className="font-mono text-sm text-slate-900 block tabular-nums">{tzs(item.total)}</b>
                      {item.balance > 0 ? (
                        <span className="text-[11px] font-mono font-bold text-rose-600 block">
                          {t('Deni:', 'Due:')} {tzs(item.balance)}
                        </span>
                      ) : (
                        <Badge variant="green">{t('Imelipwa', 'Paid')}</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-xs">
                    <span className="text-slate-500 leading-snug break-words">{item.arrangement}</span>
                    <span className="text-blue-700 font-bold inline-flex items-center gap-1 shrink-0">
                      <Receipt size={13} /> {t('Risiti', 'Receipt')}
                    </span>
                  </div>
                </div>
              )
            })}
            {filteredIssues.length === 0 && (
              <div className="mobile-card p-6 text-center text-xs text-slate-400">
                {t('Hakuna rekodi ya mafuta inayolingana na utafutaji huu.', 'No fuel issue records match this filter.')}
              </div>
            )}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={filteredIssues}
              getRowId={r => r.id}
              filterTitle={t('Orodha ya Mafuta Yaliyotolewa', 'Daily Fuel Issues Ledger')}
              filterSubtitle={t('Chuja risiti za mafuta kwa mvuvi, boti, aina au utaratibu wa malipo', 'Search and filter fuel issues by receipt #, boat, fisherman, or payment type')}
              searchPlaceholder={t('Tafuta risiti (FUEL-...), boti au mvuvi...', 'Search by receipt #, boat, or fisherman...')}
              searchAccessor={item => {
                const sup = suppliers.find(x => x.id === item.supId)
                const boat = boats.find(b => b.id === item.boatId)
                return `${item.no} ${sup?.name || item.supId} ${item.boatReg || boat?.code || boat?.regNo || ''} ${boat?.name || ''} ${item.fuel} ${item.arrangement}`
              }}
              filters={[
                {
                  key: 'arrangement',
                  label: t('Malipo', 'Payment Type'),
                  allLabel: t('Aina Zote', 'All Payment Types'),
                  accessor: item => item.arrangement,
                },
                {
                  key: 'fuel',
                  label: t('Mafuta', 'Fuel'),
                  allLabel: t('Mafuta Yote', 'All Fuels'),
                  accessor: item => item.fuel,
                },
              ]}
              dateAccessor={item => item.date}
              dateLabel={t('Tarehe', 'Date')}
              toggle={{
                label: t('Yenye Deni Tu', 'Has Balance Only'),
                predicate: item => (item.balance || 0) > 0,
              }}
              toolbarRight={
                <button
                  type="button"
                  onClick={() => openIssueModal()}
                  className="btn-primary text-xs whitespace-nowrap bg-emerald-600 hover:bg-emerald-500 font-bold"
                >
                  <Plus size={14} /> {t('Toa Mafuta', 'Record Fuel Issue')}
                </button>
              }
              emptyText={t('Hakuna rekodi ya mafuta inayolingana na utafutaji huu.', 'No fuel issue records match this filter.')}
              columns={[
                {
                  id: 'no',
                  header: t('Risiti #', 'Receipt #'),
                  accessorKey: 'no',
                  cell: ({ row }) => {
                    const item = row.original
                    const sup = suppliers.find(x => x.id === item.supId)
                    const boat = boats.find(b => b.id === item.boatId)
                    return (
                      <TableCode
                        onClick={() => {
                          setReceiptRecord({
                            ...item,
                            supName: sup?.name || item.supId,
                            supNo: sup?.no || '—',
                            boatReg: item.boatReg || boat?.regNo || boat?.code || '—',
                            boatName: boat?.name || '—',
                          })
                          setIssueStep(3)
                          setIssueModalOpen(true)
                        }}
                      >
                        {item.no}
                      </TableCode>
                    )
                  },
                },
                {
                  id: 'date',
                  header: t('Tarehe na Saa', 'Date & Time'),
                  accessorKey: 'date',
                  cell: ({ row }) => <TableStack title={row.original.date} sub={fmtT(row.original.at || row.original.date)} mono />,
                },
                {
                  id: 'sup',
                  header: t('Mvuvi / BMU', 'Fisherman / BMU'),
                  accessorFn: item => suppliers.find(x => x.id === item.supId)?.name || item.supId,
                  cell: ({ row }) => {
                    const sup = suppliers.find(x => x.id === row.original.supId)
                    return <TableStack title={sup?.name || row.original.supId} sub={sup?.phone || '-'} />
                  },
                },
                {
                  id: 'boat',
                  header: t('Boti & Namba', 'Boat & Reg'),
                  accessorFn: item => {
                    const boat = boats.find(b => b.id === item.boatId)
                    return item.boatReg || boat?.code || boat?.regNo || '-'
                  },
                  cell: ({ row }) => {
                    const item = row.original
                    const boat = boats.find(b => b.id === item.boatId)
                    return (
                      <TableStack
                        title={item.boatReg || boat?.code || boat?.regNo || '-'}
                        sub={`${boat?.name ? `${boat.name} · ` : ''}${item.notes || t('Safari ya Uvuvi Ziwani', 'Lake Fishing Expedition')}`}
                        mono
                      />
                    )
                  },
                },
                {
                  id: 'fuelQty',
                  header: t('Mafuta & Kiasi', 'Fuel & Quantity'),
                  accessorKey: 'litres',
                  cell: ({ row }) => {
                    const item = row.original
                    return (
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={item.fuel === 'Petrol' ? 'amber' : 'blue'}>
                            {item.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel')}
                          </Badge>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">{f(item.litres)} L</span>
                        </div>
                        <span className="text-[11px] text-slate-400 block mt-0.5">@ TZS {f(item.price)}/L</span>
                      </div>
                    )
                  },
                },
                {
                  id: 'total',
                  header: t('Jumla (TZS)', 'Total Amount'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'total',
                  cell: ({ row }) => <span className="font-mono font-bold text-slate-900 tabular-nums">{tzs(row.original.total)}</span>,
                },
                {
                  id: 'arrangement',
                  header: t('Aina ya Malipo', 'Payment Type'),
                  accessorKey: 'arrangement',
                  cell: ({ row }) => {
                    const arr = row.original.arrangement
                    return (
                      <Badge variant={arr === 'Cash' ? 'green' : arr === 'Partial' ? 'amber' : 'blue'}>
                        {arr === 'Cash'
                          ? t('Taslimu', 'Cash')
                          : arr === 'Partial'
                          ? t('Nusu', 'Partial')
                          : arr === 'By Fish Delivery'
                          ? t('Kwa Samaki', 'By Fish Delivery')
                          : arr}
                      </Badge>
                    )
                  },
                },
                {
                  id: 'paid',
                  header: t('Imelipwa Sasa', 'Paid Now'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'paid',
                  cell: ({ row }) => <span className="font-mono text-emerald-700 font-medium tabular-nums">{tzs(row.original.paid)}</span>,
                },
                {
                  id: 'balance',
                  header: t('Deni Lililobaki', 'Outstanding'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'balance',
                  cell: ({ row }) => (
                    <span className="font-mono font-bold tabular-nums">
                      {row.original.balance > 0 ? (
                        <span className="text-red-600">+{tzs(row.original.balance)}</span>
                      ) : (
                        <span className="text-slate-400">TZS 0</span>
                      )}
                    </span>
                  ),
                },
                {
                  id: 'actions',
                  header: t('Hatua', 'Action'),
                  enableSorting: false,
                  meta: { align: 'right', nowrap: true },
                  cell: ({ row }) => {
                    const item = row.original
                    const sup = suppliers.find(x => x.id === item.supId)
                    const boat = boats.find(b => b.id === item.boatId)
                    return (
                      <TableViewBtn
                        label={t('Risiti', 'Receipt')}
                        onClick={() => {
                          setReceiptRecord({
                            ...item,
                            supName: sup?.name || item.supId,
                            supNo: sup?.no || '—',
                            boatReg: item.boatReg || boat?.regNo || boat?.code || '—',
                            boatName: boat?.name || '—',
                          })
                          setIssueStep(3)
                          setIssueModalOpen(true)
                        }}
                      />
                    )
                  },
                },
              ]}
            />
          </div>
        </div>
      )}

      {/* VIEW: FISHERMAN ACCOUNTS, CAPTAIN BOATS & CREW MEMBERS ROSTER */}
      {activeView === 'accounts' && (
        <div className="flex flex-col gap-3.5">
          {/* Operator Registration Guide Callout */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-gradient-to-r from-[#052d56] to-slate-900 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <BadgeCheck size={18} className="text-sky-300 shrink-0" />
                <b className="text-sm">{t('Usajili wa Wavuvi, Manahodha na Boti', 'Fisherman, Vessel & Crew Registry')}</b>
              </div>
              <p className="text-xs text-blue-100 max-w-2xl m-0">
                {t(
                  'Imeunganishwa moja kwa moja na moduli ya Boti, Wahudumu, na Manunuzi. Chagua mvuvi/boti iliyopo au sajili mpya pamoja na kituo chake.',
                  'Directly synced with Fleet, Crew, and Procurement. Link an existing fisherman/boat or register a new vessel, landing BMU, and crew roster.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateAccountModal}
              className="w-full sm:w-auto min-h-[42px] px-4 py-2 bg-white text-blue-950 hover:bg-blue-50 font-bold text-xs rounded-xl shadow transition whitespace-nowrap flex items-center justify-center gap-1.5"
            >
              <UserPlus size={14} /> {t('Sajili Mvuvi & Boti', 'Onboard Fisherman & Boat')}
            </button>
          </div>

          {/* Search bar for Fisherman & Boat Accounts */}
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder={t('Tafuta mvuvi, nahodha, boti, simu, au mwalo...', 'Search fisherman, captain, boat name/reg, phone, or BMU...')}
              value={accountSearch}
              onChange={e => setAccountSearch(e.target.value)}
              className="input-field !pl-10 text-xs"
            />
          </div>

          {/* Fisherman Accounts Cards Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {filteredSuppliers.map(sup => {
              const statement = supAccountStatement(s, sup.id)
              const boat = getBoatForSupplier(sup)
              const crewList = getMergedBoatCrew(boat)
              const totalKgDelivered = (s.batches || [])
                .filter(b => b.sup === sup.id)
                .reduce((sum, b) => sum + (+b.kg || 0), 0)

              return (
                <div
                  key={sup.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-sm hover:border-blue-400 transition flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    {/* Header: Captain & Vessel */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-900 flex items-center justify-center font-black text-sm shrink-0">
                          {(sup.name || 'MV').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <b className="text-sm sm:text-base text-slate-900 leading-snug break-words">{sup.name}</b>
                            <Badge variant="green">{sup.status || t('Hai', 'Active')}</Badge>
                          </div>
                          <span className="text-[11px] text-slate-500 font-mono block mt-0.5 leading-snug break-words">
                            {sup.no || '—'} · {sup.phone || '—'}
                          </span>
                          <span className="text-[11px] text-slate-500 flex items-center gap-1 leading-snug break-words">
                            <MapPin size={11} className="text-slate-400 shrink-0" />
                            <span>{sup.site || boat?.landingSite || '—'}</span>
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">{t('Boti', 'Vessel')}</span>
                        <b className="font-mono text-xs sm:text-sm text-slate-900 block">{boat?.code || boat?.regNo || '—'}</b>
                      </div>
                    </div>

                    {/* Boat Specifications Card */}
                    <div className="p-2.5 sm:p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <div className="min-w-0">
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">{t('Jina la Boti', 'Vessel Name')}</span>
                        <b className="text-slate-800 block leading-snug break-words">{boat?.name || sup.boat || t('Haijasajiliwa', 'Not Linked')}</b>
                      </div>
                      <div className="min-w-0">
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">{t('Injini', 'Engine')}</span>
                        <span className="text-slate-700 font-medium leading-snug break-words block">{boat?.engine || '—'}</span>
                      </div>
                      <div className="col-span-2 sm:col-span-1 min-w-0">
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">{t('Muundo', 'Hull Type')}</span>
                        <span className="text-slate-700 leading-snug break-words block">{boat?.boatType || '—'}</span>
                      </div>
                    </div>

                    {/* Assigned Crew Members Roster */}
                    <div className="p-2.5 sm:p-3 bg-blue-50/60 rounded-xl border border-blue-200/80">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Users size={14} className="text-blue-800 shrink-0" />
                          <b className="text-xs text-blue-950 font-bold leading-tight break-words">{t('Mabaharia wa Boti', 'Assigned Boat Crew')}</b>
                          <span className="px-1.5 py-0.2 rounded-full bg-blue-200/70 text-blue-900 font-mono text-[10px] font-bold shrink-0">
                            {crewList.length}
                          </span>
                        </div>
                        {boat && (
                          <button
                            type="button"
                            onClick={() => openAddCrewModal(boat, sup)}
                            className="text-[11px] font-bold text-blue-800 hover:text-blue-950 hover:underline flex items-center gap-1 shrink-0"
                          >
                            <Plus size={12} /> {t('Ongeza Baharia', 'Add Crew')}
                          </button>
                        )}
                      </div>

                      {crewList.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {crewList.slice(0, 4).map((c, idx) => (
                            <div
                              key={idx}
                              className="bg-white p-2 rounded-lg border border-blue-100 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-900 font-bold text-[10px] flex items-center justify-center shrink-0">
                                  {c.name.slice(0, 1)}
                                </div>
                                <div className="min-w-0">
                                  <b className="text-slate-900 text-[11px] block leading-tight break-words">{c.name}</b>
                                  <span className="text-[10px] text-slate-500 block leading-tight break-words">{c.role}</span>
                                </div>
                              </div>
                              <span className="text-[10px] text-slate-400 font-mono shrink-0">{c.phone || '-'}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500 py-1">
                          {boat
                            ? t('Hakuna mabaharia waliopangiwa boti hii bado.', 'No crew members assigned to this boat yet.')
                            : t('Unganisha boti kwanza kupangia mabaharia.', 'Link a boat first to assign crew members.')}
                        </div>
                      )}
                    </div>

                    {/* 3 KPI Chips */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="min-w-0 p-2 bg-red-50/80 border border-red-200 rounded-xl text-center">
                        <span className="text-[10px] uppercase font-bold text-red-700 block leading-tight break-words">{t('Deni Mafuta', 'Fuel Debt')}</span>
                        <b className="text-xs sm:text-sm font-mono font-bold text-red-700 block leading-tight break-words tabular-nums">{tzs(statement.fuelDebt)}</b>
                      </div>

                      <div className="min-w-0 p-2 bg-blue-50/80 border border-blue-200 rounded-xl text-center">
                        <span className="text-[10px] uppercase font-bold text-blue-700 block leading-tight break-words">{t('Samaki (kg)', 'Delivered')}</span>
                        <b className="text-xs sm:text-sm font-mono font-bold text-blue-900 block leading-tight break-words tabular-nums">{f(totalKgDelivered)} kg</b>
                      </div>

                      <div className="min-w-0 p-2 bg-amber-50/80 border border-amber-200 rounded-xl text-center">
                        <span className="text-[10px] uppercase font-bold text-amber-800 block leading-tight break-words">{t('Salio Halisi', 'Net Balance')}</span>
                        <b className="text-xs sm:text-sm font-mono font-bold text-amber-900 block leading-tight break-words tabular-nums">
                          {statement.netBalance < 0 ? `-${tzs(Math.abs(statement.netBalance))}` : tzs(statement.netBalance)}
                        </b>
                      </div>
                    </div>
                  </div>

                  {/* Actions footer */}
                  <div className="pt-2.5 border-t border-slate-100 grid grid-cols-2 sm:flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFisherman(sup)
                        setFishermanTab('crew')
                      }}
                      className="sm:flex-1 min-h-[42px] px-3 py-2 bg-[#052d56] hover:bg-blue-900 text-white rounded-xl text-xs font-bold transition flex items-center justify-center text-center leading-tight gap-1.5 shadow-sm"
                    >
                      <User size={13} className="shrink-0" /> <span>{t('Akaunti & Mabaharia', 'Account & Crew')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openIssueModal({ supId: sup.id, boatId: boat?.id || '' })}
                      className="min-h-[42px] px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition flex items-center justify-center text-center leading-tight gap-1.5"
                    >
                      <FuelIcon size={14} className="shrink-0" /> <span>{t('Toa Mafuta', 'Issue Fuel')}</span>
                    </button>
                  </div>
                </div>
              )
            })}
            {filteredSuppliers.length === 0 && (
              <div className="col-span-full mobile-card p-8 text-center text-xs text-slate-400">
                {t('Hakuna akaunti ya mvuvi inayolingana na utafutaji huu.', 'No fisherman accounts match your search.')}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW: FUEL STOCK & STORAGE TANKS */}
      {activeView === 'stock' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 m-0">{t('Stoo ya Mafuta & Matanki ya Kuhifadhia', 'Fuel Stock & Storage Dispensary Tanks')}</h3>
              <p className="text-xs text-slate-500 m-0">
                {t('Matanki ya mafuta kwa eneo, asilimia ya ujazo, bei ya pampu, na rekodi za kujaza.', 'Dispensary tanks by location, current capacity percentages, pump prices, and restock records.')}
              </p>
            </div>
            <button
              type="button"
              onClick={openPurchaseModal}
              className="btn-primary text-xs w-full sm:w-auto justify-center"
            >
              <Plus size={14} /> {t('Sajili Manunuzi ya Mafuta', 'Record Fuel Purchase (Restock)')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {tanks.map(tank => {
              const pct = Math.round(((tank.current || 0) / (tank.capacity || 5000)) * 100)
              const isPetrol = tank.fuel === 'Petrol'
              return (
                <div
                  key={tank.id}
                  onClick={() => setViewTank({ ...tank, pct })}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between cursor-pointer hover:border-blue-300 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-mono text-slate-400 block leading-tight break-words">{tank.location}</span>
                        <h4 className="text-sm font-bold text-slate-900 m-0 mt-0.5 leading-snug break-words">{tank.name}</h4>
                      </div>
                      <Badge variant={isPetrol ? 'amber' : 'blue'}>{isPetrol ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel')}</Badge>
                    </div>

                    <div className="flex items-baseline gap-2 mt-3">
                      <span className="text-2xl font-black font-mono text-slate-900 tabular-nums">{f(tank.current)}</span>
                      <span className="text-xs text-slate-500 font-medium">/ {f(tank.capacity)} L</span>
                    </div>

                    <div className="mt-2">
                      <div className="flex justify-between text-[11px] mb-1 font-semibold">
                        <span className="text-slate-500">{t('Kipimo cha Tanki', 'Level Gauge')}</span>
                        <span className={pct < 20 ? 'text-red-600 font-bold' : 'text-slate-700'}>{pct}% {t('Imejaa', 'Full')}</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            pct < 20
                              ? 'bg-red-500'
                              : isPetrol
                                ? 'bg-gradient-to-r from-amber-500 to-amber-600'
                                : 'bg-gradient-to-r from-blue-500 to-blue-700'
                          }`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500">{t('Bei ya Pampu:', 'Pump Sell Price:')}</span>
                    <b className="font-mono text-slate-900 tabular-nums">TZS {f(tank.sellPrice)} / L</b>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={tanks}
              getRowId={r => r.id}
              filterTitle={t('Stoo ya Mafuta kwa Eneo & Thamani', 'Fuel Stock by Location & Pump Valuation')}
              filterSubtitle={t('Chuja matanki kwa eneo, aina ya mafuta au kiwango', 'Filter storage tanks by location, fuel product, or fill status')}
              searchPlaceholder={t('Tafuta eneo au jina la tanki...', 'Search tank name or location...')}
              searchAccessor={tk => `${tk.location} ${tk.name} ${tk.fuel}`}
              filters={[
                {
                  key: 'fuel',
                  label: t('Mafuta', 'Fuel Type'),
                  allLabel: t('Aina Zote', 'All Fuels'),
                  accessor: tk => tk.fuel,
                },
                {
                  key: 'status',
                  label: t('Hali', 'Status'),
                  allLabel: t('Hali Zote', 'All Status'),
                  accessor: tk => {
                    const pct = Math.round(((tk.current || 0) / (tk.capacity || 5000)) * 100)
                    return pct < 20 ? t('Inahitaji Kujazwa', 'Refill Required') : t('Sawa', 'Optimal')
                  },
                },
              ]}
              columns={[
                {
                  id: 'location',
                  header: t('Eneo', 'Location'),
                  accessorKey: 'location',
                  cell: ({ row }) => <span className="font-semibold text-slate-900">{row.original.location}</span>,
                },
                {
                  id: 'name',
                  header: t('Jina la Tanki', 'Tank Name'),
                  accessorKey: 'name',
                },
                {
                  id: 'fuel',
                  header: t('Aina ya Mafuta', 'Fuel Type'),
                  accessorKey: 'fuel',
                  cell: ({ row }) => (
                    <Badge variant={row.original.fuel === 'Petrol' ? 'amber' : 'blue'}>
                      {row.original.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel')}
                    </Badge>
                  ),
                },
                {
                  id: 'current',
                  header: t('Stoo (L)', 'Stock (L)'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'current',
                  cell: ({ row }) => <span className="font-mono font-bold text-slate-900 tabular-nums">{f(row.original.current)} L</span>,
                },
                {
                  id: 'capacity',
                  header: t('Ujazo', 'Capacity'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'capacity',
                  cell: ({ row }) => <span className="font-mono text-slate-500 tabular-nums">{f(row.original.capacity)} L</span>,
                },
                {
                  id: 'level',
                  header: t('Kiwango (%)', 'Level (%)'),
                  accessorFn: tk => Math.round(((tk.current || 0) / (tk.capacity || 5000)) * 100),
                  cell: ({ getValue }) => {
                    const pct = getValue()
                    return (
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs tabular-nums">{pct}%</span>
                        <div className="w-16 bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div className={`h-full ${pct < 20 ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                      </div>
                    )
                  },
                },
                {
                  id: 'buyPrice',
                  header: t('Bei ya Kununua / L', 'Purchase Cost / L'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'buyPrice',
                  cell: ({ row }) => <span className="font-mono text-xs tabular-nums">TZS {f(row.original.buyPrice)}</span>,
                },
                {
                  id: 'sellPrice',
                  header: t('Bei ya Kuuzia / L', 'Selling Price / L'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'sellPrice',
                  cell: ({ row }) => <span className="font-mono font-bold text-blue-900 text-xs tabular-nums">TZS {f(row.original.sellPrice)}</span>,
                },
                {
                  id: 'status',
                  header: t('Hali', 'Status'),
                  accessorFn: tk => Math.round(((tk.current || 0) / (tk.capacity || 5000)) * 100),
                  cell: ({ getValue }) => {
                    const pct = getValue()
                    return (
                      <Badge variant={pct < 20 ? 'red' : 'green'}>
                        {pct < 20 ? t('Inahitaji Kujazwa', 'Refill Required') : t('Sawa', 'Optimal')}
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
                    const tk = row.original
                    const pct = Math.round(((tk.current || 0) / (tk.capacity || 5000)) * 100)
                    return <TableViewBtn onClick={() => setViewTank({ ...tk, pct })} />
                  },
                },
              ]}
            />
          </div>
        </div>
      )}

      {/* VIEW: BULK FUEL SUPPLIER PURCHASES */}
      {activeView === 'purchases' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 m-0">{t('Manunuzi ya Mafuta kwa Jumla', 'Bulk Fuel Supplier Deliveries')}</h3>
              <p className="text-xs text-slate-500 m-0">
                {t('Mafuta yaliyopokelewa kutoka kwa wasambazaji wa jumla kuingia kwenye matanki.', 'Purchases received from bulk fuel suppliers with delivery note verification.')}
              </p>
            </div>
            <button
              type="button"
              onClick={openPurchaseModal}
              className="btn-primary text-xs w-full sm:w-auto justify-center"
            >
              <Plus size={14} /> {t('Sajili Manunuzi ya Mafuta', 'Record Fuel Purchase')}
            </button>
          </div>

          <div className="md:hidden flex flex-col gap-2.5">
            {purchases.map(p => (
              <div key={p.id} className="mobile-card flex items-center justify-between gap-2.5 cursor-pointer" onClick={() => setViewFuelPurchase(p)}>
                <div className="min-w-0">
                  <b className="text-sm text-slate-900 block leading-snug break-words">{p.supName || 'Lake Oil Ltd'}</b>
                  <span className="text-[11px] font-mono text-blue-800 block leading-snug break-words">{p.no} · {p.date}</span>
                  <span className="text-[11px] text-slate-500">
                    {p.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel')} · {f(p.litres)} L
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <b className="font-mono text-sm text-slate-900 block tabular-nums">{tzs(p.total)}</b>
                  <Badge variant={p.status === 'Paid' ? 'green' : p.status === 'Partial' ? 'amber' : 'blue'}>
                    {p.status === 'Paid' ? t('Imelipwa', 'Paid') : p.status === 'Partial' ? t('Nusu', 'Partial') : t('Inasubiri', 'Pending')}
                  </Badge>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={purchases}
              getRowId={r => r.id}
              filterTitle={t('Manunuzi ya Mafuta kwa Jumla', 'Bulk Fuel Deliveries')}
              filterSubtitle={t('Chuja manunuzi ya mafuta kwa msambazaji, aina au hali ya malipo', 'Search and filter bulk fuel deliveries by supplier, fuel, or payment status')}
              searchPlaceholder={t('Tafuta manunuzi # au msambazaji...', 'Search purchase # or supplier...')}
              searchAccessor={p => `${p.no} ${p.supName || 'Lake Oil Ltd'} ${p.fuel} ${p.docRef || ''}`}
              filters={[
                {
                  key: 'fuel',
                  label: t('Mafuta', 'Fuel'),
                  allLabel: t('Aina Zote', 'All Fuels'),
                  accessor: p => p.fuel,
                },
                {
                  key: 'status',
                  label: t('Malipo', 'Status'),
                  allLabel: t('Hali Zote', 'All Status'),
                  accessor: p => p.status,
                },
              ]}
              dateAccessor={p => p.date}
              dateLabel={t('Tarehe', 'Date')}
              onRowClick={p => setViewFuelPurchase(p)}
              columns={[
                {
                  id: 'no',
                  header: t('Manunuzi #', 'Purchase #'),
                  accessorKey: 'no',
                  cell: ({ row }) => <TableCode onClick={() => setViewFuelPurchase(row.original)}>{row.original.no}</TableCode>,
                },
                {
                  id: 'date',
                  header: t('Tarehe', 'Date'),
                  accessorKey: 'date',
                  cell: ({ row }) => <span className="font-mono text-xs text-slate-600">{row.original.date}</span>,
                },
                {
                  id: 'supName',
                  header: t('Msambazaji wa Mafuta', 'Fuel Supplier'),
                  accessorFn: p => p.supName || 'Lake Oil Ltd',
                  cell: ({ getValue }) => <span className="font-semibold text-slate-900">{getValue()}</span>,
                },
                {
                  id: 'fuel',
                  header: t('Aina ya Mafuta', 'Fuel Type'),
                  accessorKey: 'fuel',
                  cell: ({ row }) => (
                    <Badge variant={row.original.fuel === 'Petrol' ? 'amber' : 'blue'}>
                      {row.original.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel')}
                    </Badge>
                  ),
                },
                {
                  id: 'litres',
                  header: t('Kiasi (L)', 'Quantity (L)'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'litres',
                  cell: ({ row }) => <span className="font-mono font-bold tabular-nums">{f(row.original.litres)} L</span>,
                },
                {
                  id: 'costPerL',
                  header: t('Bei / Lita', 'Purchase Price / L'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'costPerL',
                  cell: ({ row }) => <span className="font-mono text-xs tabular-nums">TZS {f(row.original.costPerL)}</span>,
                },
                {
                  id: 'total',
                  header: t('Jumla ya Gharama', 'Total Cost'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'total',
                  cell: ({ row }) => <span className="font-mono font-bold text-slate-900 tabular-nums">{tzs(row.original.total)}</span>,
                },
                {
                  id: 'status',
                  header: t('Hali ya Malipo', 'Payment Status'),
                  accessorKey: 'status',
                  cell: ({ row }) => (
                    <Badge variant={row.original.status === 'Paid' ? 'green' : row.original.status === 'Partial' ? 'amber' : 'blue'}>
                      {row.original.status === 'Paid' ? t('Imelipwa', 'Paid') : row.original.status === 'Partial' ? t('Nusu', 'Partial') : t('Inasubiri', 'Pending')}
                    </Badge>
                  ),
                },
                {
                  id: 'docRef',
                  header: t('Hati ya Kupokelea', 'Delivery Note'),
                  accessorFn: p => p.docRef || 'DN-8891.pdf',
                  cell: ({ getValue }) => <span className="font-mono text-xs text-blue-800">{getValue()}</span>,
                },
                {
                  id: 'actions',
                  header: t('Vitendo', 'Actions'),
                  enableSorting: false,
                  meta: { align: 'right', nowrap: true },
                  cell: ({ row }) => <TableViewBtn onClick={() => setViewFuelPurchase(row.original)} />,
                },
              ]}
            />
          </div>
        </div>
      )}

      {/* VIEW: CATCH & FUEL CROSS-SETTLEMENTS */}
      {activeView === 'settlements' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 m-0">{t('Makato ya Deni la Mafuta Kwenye Samaki', 'Catch & Fuel Cross-Settlement')}</h3>
              <p className="text-xs text-slate-500 m-0">
                {t('Makato ya moja kwa moja ya deni la mafuta mvuvi anapoleta samaki (Thamani ya Samaki - Deni la Mafuta = Malipo Halisi).', 'Automatic deduction of outstanding fuel debt when fishermen land fish batches (Fish Value - Fuel Debt = Net Payout).')}
              </p>
            </div>
            <button
              type="button"
              onClick={openSettlementModal}
              className="btn-primary text-xs bg-amber-600 hover:bg-amber-500 font-bold w-full sm:w-auto justify-center"
            >
              <Plus size={14} /> {t('Fanya Makato ya Samaki', 'Execute Catch Settlement')}
            </button>
          </div>

          <div className="md:hidden flex flex-col gap-2.5">
            {settlements.map(item => {
              const sup = suppliers.find(x => x.id === item.supId)
              return (
                <div
                  key={item.id}
                  className="mobile-card flex items-center justify-between gap-2.5 cursor-pointer"
                  onClick={() => setViewSettlement({ ...item, supName: sup?.name || item.supId })}
                >
                  <div className="min-w-0">
                    <b className="text-sm text-slate-900 block leading-snug break-words">{sup?.name || item.supId}</b>
                    <span className="text-[11px] font-mono text-blue-800 block leading-snug break-words">{item.no} · {item.date}</span>
                    <span className="text-[11px] text-rose-600 font-mono">
                      {t('Deni:', 'Deducted:')} -{tzs(item.fuelDeducted || 0)}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <b className="font-mono text-sm text-emerald-700 block tabular-nums">{tzs(item.netPayable)}</b>
                    <Badge variant="blue">{item.method}</Badge>
                  </div>
                </div>
              )
            })}
            {settlements.length === 0 && (
              <div className="mobile-card p-6 text-center text-xs text-slate-400">
                {t('Hakuna makato ya samaki yaliyorekodiwa bado.', 'No catch & fuel cross-settlements recorded yet.')}
              </div>
            )}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={settlements}
              getRowId={r => r.id}
              filterTitle={t('Makato ya Deni la Mafuta', 'Catch & Fuel Cross-Settlements')}
              filterSubtitle={t('Chuja makato ya samaki kwa mvuvi, njia ya malipo au tarehe', 'Filter cross-settlement vouchers by fisherman, payout method, or date')}
              searchPlaceholder={t('Tafuta makato #, mvuvi au mzigo...', 'Search settlement #, fisherman, or batch...')}
              searchAccessor={item => {
                const sup = suppliers.find(x => x.id === item.supId)
                return `${item.no} ${sup?.name || item.supId} ${sup?.no || ''} ${item.purId || ''} ${item.notes || ''}`
              }}
              filters={[
                {
                  key: 'method',
                  label: t('Njia', 'Method'),
                  allLabel: t('Njia Zote', 'All Methods'),
                  accessor: item => item.method,
                },
              ]}
              dateAccessor={item => item.date}
              dateLabel={t('Tarehe', 'Date')}
              emptyText={t('Hakuna makato ya samaki yaliyorekodiwa bado.', 'No catch & fuel cross-settlements recorded yet.')}
              columns={[
                {
                  id: 'no',
                  header: t('Makato #', 'Settlement #'),
                  accessorKey: 'no',
                  cell: ({ row }) => {
                    const item = row.original
                    const sup = suppliers.find(x => x.id === item.supId)
                    return <TableCode onClick={() => setViewSettlement({ ...item, supName: sup?.name || item.supId })}>{item.no}</TableCode>
                  },
                },
                {
                  id: 'date',
                  header: t('Tarehe na Saa', 'Date & Time'),
                  accessorKey: 'date',
                  cell: ({ row }) => <TableStack title={row.original.date} sub={fmtT(row.original.at || row.original.date)} mono />,
                },
                {
                  id: 'sup',
                  header: t('Mvuvi / Nahodha', 'Fisherman / Captain'),
                  accessorFn: item => suppliers.find(x => x.id === item.supId)?.name || item.supId,
                  cell: ({ row }) => {
                    const sup = suppliers.find(x => x.id === row.original.supId)
                    return <TableStack title={sup?.name || row.original.supId} sub={sup?.no || '-'} />
                  },
                },
                {
                  id: 'fishTotal',
                  header: t('Thamani ya Samaki', 'Gross Fish Value'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'fishTotal',
                  cell: ({ row }) => <span className="font-mono text-slate-800 font-semibold tabular-nums">{tzs(row.original.fishTotal)}</span>,
                },
                {
                  id: 'fuelDeducted',
                  header: t('Deni Lililokatwa', 'Fuel Debt Recovered'),
                  meta: { align: 'right', nowrap: true },
                  accessorFn: item => item.fuelDeducted || 0,
                  cell: ({ getValue }) => <span className="font-mono text-red-600 font-bold tabular-nums">-{tzs(getValue())}</span>,
                },
                {
                  id: 'netPayable',
                  header: t('Malipo Halisi kwa Mvuvi', 'Net Paid to Fisherman'),
                  meta: { align: 'right', nowrap: true },
                  accessorKey: 'netPayable',
                  cell: ({ row }) => <span className="font-mono font-black text-emerald-700 tabular-nums">{tzs(row.original.netPayable)}</span>,
                },
                {
                  id: 'method',
                  header: t('Njia ya Malipo', 'Disbursement Method'),
                  accessorKey: 'method',
                  cell: ({ row }) => <Badge variant="blue">{row.original.method}</Badge>,
                },
                {
                  id: 'purId',
                  header: t('Mzigo Husika', 'Linked Batch'),
                  accessorFn: item => item.purId || '-',
                  cell: ({ getValue }) => <span className="font-mono text-xs text-slate-600">{getValue()}</span>,
                },
                {
                  id: 'notes',
                  header: t('Maelezo', 'Notes'),
                  accessorKey: 'notes',
                  cell: ({ row }) => <span className="text-xs text-slate-500 max-w-xs leading-snug break-words">{row.original.notes}</span>,
                },
                {
                  id: 'actions',
                  header: t('Vitendo', 'Actions'),
                  enableSorting: false,
                  meta: { align: 'right', nowrap: true },
                  cell: ({ row }) => {
                    const item = row.original
                    const sup = suppliers.find(x => x.id === item.supId)
                    return <TableViewBtn onClick={() => setViewSettlement({ ...item, supName: sup?.name || item.supId })} />
                  },
                },
              ]}
            />
          </div>
        </div>
      )}

      {/* VIEW: REPORTS & MARGIN ANALYTICS */}
      {activeView === 'reports' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 m-0">{t('Ripoti za Mafuta & Uchambuzi wa Faida', 'Fuel Reports & Profit Margin Analytics')}</h3>
              <p className="text-xs text-slate-500 m-0">
                {t('Lita zilizotolewa kwa wiki, mapato ya mauzo ya mafuta, na faida ya pampu.', 'Weekly litres issued, gross sales revenue, pump margins, and automated reconciliation reports.')}
              </p>
            </div>
            <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 w-full sm:w-auto">
              {[
                { id: 'This Month', label: t('Mwezi Huu', 'This Month') },
                { id: 'Last 3 Months', label: t('Miezi 3', '3 Months') },
                { id: 'Custom', label: t('Zote', 'All Time') },
              ].map(period => (
                <button
                  key={period.id}
                  type="button"
                  onClick={() => setReportPeriod(period.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition text-center ${
                    reportPeriod === period.id ? 'bg-[#052d56] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {period.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block leading-tight break-words">{t('Jumla ya Mafuta Yaliyotolewa', 'Total Fuel Issued')}</span>
                <b className="text-xl sm:text-2xl font-black font-mono text-slate-900 mt-1 block tabular-nums">{f(totalLitresDispensed)} L</b>
                <span className="text-[11px] text-emerald-600 font-medium">{issues.length} {t('miamala iliyorekodiwa', 'transactions logged')}</span>
              </div>
              <div className="p-2.5 bg-blue-50 text-blue-800 rounded-xl shrink-0">
                <FuelIcon size={22} />
              </div>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block leading-tight break-words">{t('Thamani ya Mauzo ya Mafuta', 'Fuel Sales Value')}</span>
                <b className="text-xl sm:text-2xl font-black font-mono text-emerald-700 mt-1 block tabular-nums leading-tight break-words">{tzs(totalFuelRevenue)}</b>
                <span className="text-[11px] text-slate-500">{t('Jumla ya mapato yaliyotozwa', 'Gross revenue invoiced')}</span>
              </div>
              <div className="p-2.5 bg-emerald-50 text-emerald-800 rounded-xl shrink-0">
                <DollarSign size={22} />
              </div>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block leading-tight break-words">{t('Faida Halisi ya Mafuta', 'Net Fuel Margin')}</span>
                <b className="text-xl sm:text-2xl font-black font-mono text-amber-700 mt-1 block tabular-nums leading-tight break-words">{tzs(totalMargin)}</b>
                <span className="text-[11px] text-amber-600 font-medium">{marginPct}% {t('faida ghafi', 'gross profit margin')}</span>
              </div>
              <div className="p-2.5 bg-amber-50 text-amber-800 rounded-xl shrink-0">
                <TrendingUp size={22} />
              </div>
            </div>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 m-0">{t('Mwenendo wa Mafuta Yaliyotolewa (Lita)', 'Fuel Issued Trend (Litres)')}</h4>
                <span className="text-xs text-slate-500">{t('Mgawanyo kwa Petroli & Dizeli', 'Breakdown by Petrol & Diesel')}</span>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-500 inline-block" /> {t('Petroli', 'Petrol')}</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-blue-600 inline-block" /> {t('Dizeli', 'Diesel')}</span>
              </div>
            </div>
            <div className="w-full h-56 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={fuelTrendData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={val => `${f(val)} L`} />
                  <Bar dataKey="petrol" fill="#f59e0b" radius={[4, 4, 0, 0]} name={t('Petroli', 'Petrol')} />
                  <Bar dataKey="diesel" fill="#2563eb" radius={[4, 4, 0, 0]} name={t('Dizeli', 'Diesel')} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                title: t('Ripoti ya Utoaji Mafuta', 'Fuel Issue Report'),
                desc: t('Daftari la kila siku la lita zilizotolewa kwa boti', 'Daily log of litres issued to fishing vessels & thermal vouchers'),
                action: () => setActiveView('issue'),
              },
              {
                title: t('Ripoti ya Mikopo ya Wavuvi & Mabaharia', 'Fisherman Credit & Crew Report'),
                desc: t('Madeni yanayodaiwa, taarifa za boti na mabaharia', 'Outstanding balances, boat specs & registered crew rosters'),
                action: () => setActiveView('accounts'),
              },
              {
                title: t('Ripoti ya Stoo & Matanki', 'Fuel Stock & Tanks Report'),
                desc: t('Vipimo vya matanki na uhakiki wa stoo', 'Readings, tank dips, and location reconciliation'),
                action: () => setActiveView('stock'),
              },
              {
                title: t('Uchambuzi wa Faida ya Mafuta', 'Fuel Margin & Profitability'),
                desc: t('Ulinganisho wa bei ya kununua na kuuza kwa lita', 'Cost vs selling price analysis and margin per litre'),
                action: () => setMarginModalOpen(true),
              },
            ].map(r => (
              <button
                key={r.title}
                type="button"
                onClick={r.action}
                className="p-3.5 bg-white rounded-2xl border border-slate-200 flex items-center justify-between gap-2 hover:border-blue-500 hover:shadow-sm transition text-left"
              >
                <div className="min-w-0">
                  <b className="text-xs text-slate-900 block">{r.title}</b>
                  <span className="text-[11px] text-slate-500 block mt-0.5">{r.desc}</span>
                </div>
                <ChevronRight size={16} className="text-blue-600 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* DETAIL MODALS */}
      {viewTank && (
        <DetailModal
          title={`${t('Taarifa za Tanki la Mafuta:', 'Fuel Tank Details:')} ${viewTank.name}`}
          subtitle={`${viewTank.location} · ${viewTank.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel')}`}
          badge={
            <Badge variant={viewTank.pct < 20 ? 'red' : 'green'}>
              {viewTank.pct < 20 ? t('Inahitaji Kujazwa', 'Refill Required') : t('Sawa', 'Optimal')}
            </Badge>
          }
          onClose={() => setViewTank(null)}
          fields={[
            { label: t('Eneo / Mwalo', 'Location'), value: viewTank.location },
            { label: t('Jina la Tanki', 'Tank Name'), value: viewTank.name },
            { label: t('Aina ya Mafuta', 'Fuel Type'), value: viewTank.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel') },
            { label: t('Kiwango Kilichopo', 'Fill Level'), value: `${viewTank.pct}%`, mono: true },
            { label: t('Stoo Iliyopo', 'Current Stock'), value: `${f(viewTank.current)} L`, mono: true, highlight: true },
            { label: t('Ujazo wa Tanki', 'Tank Capacity'), value: `${f(viewTank.capacity)} L`, mono: true },
            { label: t('Bei ya Kununua / Lita', 'Purchase Cost / L'), value: tzs(viewTank.buyPrice), mono: true },
            { label: t('Bei ya Kuuzia / Lita', 'Selling Price / L'), value: tzs(viewTank.sellPrice), mono: true, highlight: true },
          ]}
        />
      )}

      {viewFuelPurchase && (
        <DetailModal
          title={`${t('Manunuzi ya Mafuta:', 'Fuel Purchase Details:')} ${viewFuelPurchase.no}`}
          subtitle={`${viewFuelPurchase.supName || 'Lake Oil Ltd'} · ${viewFuelPurchase.date}`}
          badge={
            <Badge variant={viewFuelPurchase.status === 'Paid' ? 'green' : viewFuelPurchase.status === 'Partial' ? 'amber' : 'blue'}>
              {viewFuelPurchase.status === 'Paid' ? t('Imelipwa', 'Paid') : viewFuelPurchase.status === 'Partial' ? t('Nusu', 'Partial') : t('Inasubiri', 'Pending')}
            </Badge>
          }
          onClose={() => setViewFuelPurchase(null)}
          fields={[
            { label: t('Namba ya Manunuzi', 'Purchase #'), value: viewFuelPurchase.no, mono: true },
            { label: t('Tarehe', 'Date'), value: viewFuelPurchase.date, mono: true },
            { label: t('Msambazaji wa Mafuta', 'Fuel Supplier'), value: viewFuelPurchase.supName || 'Lake Oil Ltd' },
            { label: t('Aina ya Mafuta', 'Fuel Type'), value: viewFuelPurchase.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel') },
            { label: t('Kiasi Kilichonunuliwa', 'Quantity Purchased'), value: `${f(viewFuelPurchase.litres)} L`, mono: true },
            { label: t('Bei kwa Lita', 'Unit Cost / L'), value: tzs(viewFuelPurchase.costPerL), mono: true },
            { label: t('Jumla ya Gharama', 'Total Cost'), value: tzs(viewFuelPurchase.total), mono: true, highlight: true },
            { label: t('Hati ya Kupokelea', 'Delivery Note'), value: viewFuelPurchase.docRef || 'DN-8891.pdf', mono: true },
          ]}
        />
      )}

      {viewSettlement && (
        <DetailModal
          title={`${t('Taarifa za Makato ya Samaki:', 'Catch Settlement Details:')} ${viewSettlement.no}`}
          subtitle={`${viewSettlement.supName} · ${viewSettlement.date}`}
          badge={<Badge variant="blue">{viewSettlement.method}</Badge>}
          onClose={() => setViewSettlement(null)}
          fields={[
            { label: t('Namba ya Makato', 'Settlement #'), value: viewSettlement.no, mono: true },
            { label: t('Tarehe', 'Date'), value: viewSettlement.date, mono: true },
            { label: t('Mvuvi / Nahodha', 'Fisherman / Captain'), value: viewSettlement.supName },
            { label: t('Mzigo Husika', 'Linked Batch'), value: viewSettlement.purId || '-', mono: true },
            { label: t('Thamani ya Samaki', 'Gross Fish Value'), value: tzs(viewSettlement.fishTotal), mono: true },
            { label: t('Deni la Mafuta Lililokatwa', 'Fuel Debt Recovered'), value: `-${tzs(viewSettlement.fuelDeducted || 0)}`, mono: true },
            { label: t('Malipo Halisi kwa Mvuvi', 'Net Paid to Fisherman'), value: tzs(viewSettlement.netPayable), mono: true, highlight: true },
            { label: t('Njia ya Malipo', 'Disbursement Method'), value: viewSettlement.method },
            { label: t('Maelezo', 'Notes'), value: viewSettlement.notes || '-', fullWidth: true },
          ]}
        />
      )}

      {/* 4. MODAL: ISSUE FUEL (DAILY) */}
      {issueModalOpen && (
        <Modal
          title={issueStep === 3 ? t('Risiti ya Mafuta', 'Fuel Issue Receipt') : t('Toa Mafuta kwa Boti ya Uvuvi', 'Issue Fuel to Fishing Boat')}
          subtitle={issueStep === 3 ? t('FishTrade ERP · Kituo cha Mafuta Mwalo', 'FishTrade ERP · Dock Dispensary') : `${t('Hatua ya', 'Step')} ${issueStep} / 2`}
          onClose={() => {
            setIssueModalOpen(false)
            setIssueStep(1)
          }}
        >
          {issueStep === 1 && (
            <div className="flex flex-col gap-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label={t('Mvuvi / Nahodha *', 'Fisherman / Captain *')}>
                  <select
                    value={issueForm.supId}
                    onChange={e => handleIssueSupChange(e.target.value)}
                    className="input-field font-semibold"
                  >
                    {suppliers.map(sup => (
                      <option key={sup.id} value={sup.id}>
                        {sup.name} ({sup.no || sup.site})
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label={t('Boti / Chombo *', 'Boat / Vessel *')}>
                  <select
                    value={issueForm.boatId}
                    onChange={e => handleIssueBoatChange(e.target.value)}
                    className="input-field font-mono font-bold"
                  >
                    {boats.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.code || b.regNo} · {b.name} ({b.captain})
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label={t('Aina ya Mafuta & Tanki *', 'Fuel Type & Dispensary Tank *')}>
                  <select
                    value={issueForm.tankId}
                    onChange={e => handleIssueTankChange(e.target.value)}
                    className="input-field"
                  >
                    {tanks.map(tk => (
                      <option key={tk.id} value={tk.id}>
                        {tk.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel')} ({tk.name} · {f(tk.current)}L)
                      </option>
                    ))}
                  </select>
                </Field>

                <div className="grid grid-cols-2 gap-2">
                  <Field label={t('Kiasi (Lita) *', 'Quantity (Litres) *')}>
                    <input
                      type="number"
                      min="1"
                      value={issueForm.litres}
                      onChange={e => setIssueForm({ ...issueForm, litres: e.target.value })}
                      className="input-field font-mono font-bold"
                    />
                  </Field>
                  <Field label={t('Bei / Lita (TZS) *', 'Price / Litre (TZS) *')}>
                    <input
                      type="number"
                      min="0"
                      value={issueForm.price}
                      onChange={e => setIssueForm({ ...issueForm, price: e.target.value })}
                      className="input-field font-mono"
                    />
                  </Field>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 bg-emerald-600 text-white rounded-lg shrink-0">
                    <FuelIcon size={18} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] text-emerald-800 font-semibold block uppercase">{t('Jumla ya Gharama', 'Total Amount')}</span>
                    <b className="text-lg sm:text-xl font-black font-mono text-emerald-950 tabular-nums block leading-tight break-words">{tzs(issueTotal)}</b>
                  </div>
                </div>
                <span className="text-xs text-emerald-700 font-medium shrink-0 tabular-nums">
                  {issueForm.litres} L @ {f(issueForm.price)}
                </span>
              </div>

              <div>
                <span className="text-xs font-bold text-slate-800 block mb-1.5">{t('Utaratibu wa Malipo', 'Payment Arrangement')}</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'Cash', label: t('Taslimu', 'Cash') },
                    { id: 'Partial', label: t('Nusu', 'Partial') },
                    { id: 'By Fish Delivery', label: t('Kwa Samaki', 'By Fish Delivery') },
                    { id: 'End of Season', label: t('Mwisho wa Msimu', 'End of Season') },
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setIssueForm({ ...issueForm, arrangement: opt.id })}
                      className={`min-h-[40px] py-2 px-2 rounded-xl border text-center text-xs font-bold transition ${
                        issueForm.arrangement === opt.id
                          ? 'border-[#052d56] bg-[#052d56] text-white shadow-sm'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIssueModalOpen(false)}
                  className="btn-secondary justify-center"
                >
                  {t('Ghairi', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => setIssueStep(2)}
                  disabled={!(+issueForm.litres > 0)}
                  className="btn-primary justify-center"
                >
                  {t('Endelea: Malipo', 'Next: Payment')} <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}

          {issueStep === 2 && (
            <div className="flex flex-col gap-3.5 text-xs">
              <div className="flex justify-between items-center p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-xs text-slate-600 font-semibold">{t('Jumla ya Gharama', 'Total Amount')}</span>
                <b className="text-base font-mono font-bold text-slate-900 tabular-nums">{tzs(issueTotal)}</b>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label={t('Kiasi Kinacholipwa Sasa (TZS) *', 'Amount Paid Now (TZS) *')}>
                  <input
                    type="number"
                    disabled={issueForm.arrangement === 'Cash' || issueForm.arrangement === 'By Fish Delivery' || issueForm.arrangement === 'End of Season'}
                    value={issueForm.arrangement === 'Cash' ? issueTotal : (issueForm.arrangement === 'Partial' ? issueForm.paid : 0)}
                    onChange={e => setIssueForm({ ...issueForm, paid: e.target.value })}
                    className="input-field font-mono font-bold text-base disabled:bg-slate-100"
                  />
                </Field>
                <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 flex flex-col justify-center">
                  <span className="text-xs text-rose-700 font-semibold">{t('Deni Linalobaki (Otomatiki)', 'Outstanding Debt (Auto)')}</span>
                  <b className="text-lg font-mono font-black text-rose-700 mt-0.5 tabular-nums">{tzs(issueOutstanding)}</b>
                </div>
              </div>

              <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl flex flex-col gap-2">
                <span className="text-xs font-bold text-blue-950 block">{t('Hatua hii itafanya:', 'This will:')}</span>
                <div className="space-y-1.5 text-xs text-blue-900">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                    <span>{t(`Punguza lita ${issueForm.litres} kutoka kwenye tanki (${selectedTankObj?.name || ''})`, `Deduct ${issueForm.litres} litres from fuel tank (${selectedTankObj?.name || ''})`)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                    <span>{t(`Ongeza ${tzs(issueTotal)} kwenye akaunti ya ${selectedSupObj?.name || 'Mvuvi'} (${selectedBoatObj?.code || selectedBoatObj?.name || ''})`, `Add ${tzs(issueTotal)} to ${selectedSupObj?.name || 'Fisherman'} (${selectedBoatObj?.code || selectedBoatObj?.name || ''})`)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                    <span>{t(`Rekodi ${tzs(issuePaid)} kama malipo yaliyopokelewa na ${tzs(issueOutstanding)} kama deni`, `Record ${tzs(issuePaid)} paid now and ${tzs(issueOutstanding)} outstanding`)}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:justify-between items-center gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIssueStep(1)} className="btn-secondary justify-center">
                  {t('Rudi', 'Back')}
                </button>
                <button
                  type="button"
                  onClick={submitIssueFuel}
                  className="btn-primary bg-emerald-600 hover:bg-emerald-700 font-bold justify-center"
                >
                  <Check size={16} /> {t('Thibitisha & Toa', 'Record Fuel Issue')}
                </button>
              </div>
            </div>
          )}

          {issueStep === 3 && receiptRecord && (
            <div className="flex flex-col gap-4 text-xs">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col gap-2 font-mono">
                <div className="text-center pb-2 border-b border-slate-200">
                  <b className="text-base font-bold text-blue-950 font-sans block">{T?.name || 'AquaCatch ERP'}</b>
                  <span className="text-xs text-slate-500 font-sans">{t('Kituo cha Mafuta · Mwalo', 'Lake Operations · Fuel Dispensary')}</span>
                  <div className="mt-1">
                    <Badge variant="green">{t('Imerekodiwa', 'Recorded')}</Badge>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{t('Namba ya Risiti', 'Receipt No.')}</span>
                    <b className="text-slate-900">{receiptRecord.no}</b>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{t('Tarehe na Saa', 'Date & Time')}</span>
                    <span className="text-slate-800">{receiptRecord.date}, {receiptRecord.time || '08:32'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{t('Mvuvi / Nahodha', 'Fisherman / Captain')}</span>
                    <b className="text-slate-900 font-sans text-right">{receiptRecord.supName} ({receiptRecord.supNo})</b>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{t('Boti / Namba', 'Boat / Reg')}</span>
                    <b className="text-slate-900 text-right">{receiptRecord.boatName} · {receiptRecord.boatReg}</b>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{t('Aina ya Mafuta', 'Fuel Type')}</span>
                    <span className="text-slate-900">{receiptRecord.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel')}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{t('Kiasi', 'Quantity')}</span>
                    <b className="text-slate-900">{receiptRecord.litres} {t('Lita', 'Litres')}</b>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{t('Bei / Lita', 'Price / Litre')}</span>
                    <span>TZS {f(receiptRecord.price)}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-slate-200 pt-1.5 font-bold text-sm">
                    <span className="text-slate-900">{t('Jumla ya Gharama', 'Total Amount')}</span>
                    <span className="text-slate-950">{tzs(receiptRecord.total)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{t('Imelipwa Sasa', 'Paid Now')}</span>
                    <span className="text-emerald-700 font-bold">{tzs(receiptRecord.paid)}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-slate-200 pt-1 font-bold">
                    <span className="text-red-700">{t('Deni Lililobaki', 'Outstanding Balance')}</span>
                    <span className="text-red-700">{tzs(receiptRecord.balance)}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-slate-200 pt-1 text-[11px] text-slate-500">
                    <span>{t('Imetolewa Na', 'Issued By')}</span>
                    <span>{receiptRecord.issuedBy}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const msg = `${receiptRecord.no} · ${receiptRecord.fuel} ${receiptRecord.litres}L · ${tzs(receiptRecord.total)}`
                    if (navigator.share) {
                      navigator.share({ title: receiptRecord.no, text: msg }).catch(() => {})
                    } else {
                      navigator.clipboard?.writeText?.(msg).catch(() => {})
                    }
                  }}
                  className="btn-secondary min-h-[42px] text-xs justify-center"
                >
                  <Share2 size={13} /> {t('Tuma', 'Share')}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-secondary min-h-[42px] text-xs justify-center"
                >
                  <Printer size={13} /> {t('Chapa', 'Print')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIssueModalOpen(false)
                    setIssueStep(1)
                  }}
                  className="btn-primary col-span-2 sm:col-span-1 min-h-[44px] text-xs justify-center"
                >
                  <Check size={13} /> {t('Maliza', 'Done')}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* 5. MODAL: UNIFIED ONBOARDING — FISHERMAN/CAPTAIN + LANDING BMU + EXISTING OR NEW BOAT + CREW */}
      {createAccountModal && (
        <Modal
          title={t('Sajili Mvuvi, Boti & Mabaharia', 'Onboard Fisherman, Vessel & Crew')}
          subtitle={t('Huunganisha moja kwa moja na Boti, Wahudumu, Wasambazaji na Mafuta', 'Syncs directly with Fleet, Crew, Suppliers, and Fuel Credit')}
          onClose={() => setCreateAccountModal(false)}
          maxWidth="max-w-3xl"
        >
          <div className="flex flex-col gap-3.5 text-xs">
            {/* Operator Stamp */}
            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                {t('Mhudumu:', 'Officer:')} {me?.name || t('Afisa wa Kituo cha Mwalo', 'Landing Station Officer')}
              </span>
              <span className="font-mono text-[11px]">{new Date().toLocaleDateString('en-GB')}</span>
            </div>

            {/* 1. Captain / Fisherman Profile (New OR Existing) */}
            <div className="p-3 sm:p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  {t('1. Taarifa za Nahodha & Mmiliki wa Akaunti', '1. Captain & Fisherman Account')}
                </span>
                <div className="grid grid-cols-2 bg-white border border-slate-200 p-0.5 rounded-lg text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setOperatorForm(prev => ({ ...prev, supMode: 'new', existingSupId: '', name: '', phone: '', nida: '' }))}
                    className={`px-2.5 py-1.5 rounded-md transition ${operatorForm.supMode === 'new' ? 'bg-[#052d56] text-white' : 'text-slate-600'}`}
                  >
                    {t('Mvuvi Mpya', 'New Fisherman')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectExistingSupplier(operatorForm.existingSupId || suppliers[0]?.id || '') || setOperatorForm(prev => ({ ...prev, supMode: 'existing' }))}
                    className={`px-2.5 py-1.5 rounded-md transition ${operatorForm.supMode === 'existing' ? 'bg-[#052d56] text-white' : 'text-slate-600'}`}
                  >
                    {t('Chagua Aliyepo', 'Existing Fisher')}
                  </button>
                </div>
              </div>

              {operatorForm.supMode === 'existing' && (
                <Field label={t('Chagua Mvuvi / Msambazaji Aliyepo *', 'Select Existing Fisherman / Supplier *')}>
                  <select
                    value={operatorForm.existingSupId}
                    onChange={e => handleSelectExistingSupplier(e.target.value)}
                    className="input-field font-bold"
                  >
                    {suppliers.map(sup => (
                      <option key={sup.id} value={sup.id}>
                        {sup.name} ({sup.no || sup.site}) · {sup.phone}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label={t('Jina Kamili la Mvuvi / Nahodha *', 'Fisherman / Captain Full Name *')}>
                  <input
                    type="text"
                    placeholder={t('mf. Juma Bakari', 'e.g. Juma Bakari')}
                    value={operatorForm.name}
                    onChange={e => setOperatorForm({ ...operatorForm, name: e.target.value })}
                    className="input-field font-bold"
                  />
                </Field>
                <Field label={t('Namba ya Simu (M-Pesa) *', 'Phone Number (M-Pesa) *')}>
                  <input
                    type="tel"
                    placeholder="0754 123 456"
                    value={operatorForm.phone}
                    onChange={e => setOperatorForm({ ...operatorForm, phone: e.target.value })}
                    className="input-field font-mono"
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label={t('Kitambulisho cha Taifa (NIDA)', 'National ID (NIDA)')}>
                  <input
                    type="text"
                    placeholder="19880412-33102-..."
                    value={operatorForm.nida}
                    onChange={e => setOperatorForm({ ...operatorForm, nida: e.target.value })}
                    className="input-field font-mono"
                  />
                </Field>

                <Field label={t('Kundi la Mvuvi', 'Fisherman Classification')}>
                  <select
                    value={operatorForm.cat}
                    onChange={e => setOperatorForm({ ...operatorForm, cat: e.target.value })}
                    className="input-field font-medium"
                  >
                    <option value="Company-managed Fishermen">{t('01 · Mvuvi wa Kampuni', '01 · Company-managed')}</option>
                    <option value="Independent Fisherman">{t('02 · Mvuvi Huru', '02 · Independent Fisherman')}</option>
                    <option value="Other Fishing Company / BMU">{t('03 · Kikundi cha BMU / Kampuni', '03 · BMU Group / Company')}</option>
                    <option value="Dealer / Fish Trader">{t('04 · Dalali / Wakala', '04 · Trader & Agent')}</option>
                  </select>
                </Field>
              </div>

              {/* Kituo / Mwalo (BMU) — Supports Existing OR Create New */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field
                  label={t('Kituo / Mwalo (BMU) *', 'Landing Site / BMU *')}
                  hint={
                    <button
                      type="button"
                      onClick={() =>
                        setOperatorForm(prev => ({
                          ...prev,
                          siteMode: prev.siteMode === 'new' ? 'existing' : 'new',
                          newSiteName: prev.siteMode === 'new' ? '' : prev.newSiteName,
                        }))
                      }
                      className="text-blue-700 hover:underline font-bold text-[11px]"
                    >
                      {operatorForm.siteMode === 'new'
                        ? t('Chagua uliopo', 'Pick existing')
                        : t('+ Unda Mwalo Mpya', '+ Create New BMU')}
                    </button>
                  }
                >
                  {operatorForm.siteMode === 'existing' ? (
                    <select
                      value={operatorForm.site}
                      onChange={e => {
                        if (e.target.value === '__NEW_SITE__') {
                          setOperatorForm(prev => ({ ...prev, siteMode: 'new', newSiteName: '' }))
                        } else {
                          setOperatorForm(prev => ({ ...prev, site: e.target.value }))
                        }
                      }}
                      className="input-field font-medium"
                    >
                      {allLandingSites.map(siteName => (
                        <option key={siteName} value={siteName}>{siteName}</option>
                      ))}
                      <option value="__NEW_SITE__">+ {t('Unda Kituo / Mwalo Mpya...', 'Create New BMU / Site...')}</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder={t('Andika jina la mwalo mpya (mf. Sengerema BMU)', 'Enter new landing site (e.g. Sengerema BMU)')}
                      value={operatorForm.newSiteName}
                      onChange={e => setOperatorForm(prev => ({ ...prev, newSiteName: e.target.value }))}
                      className="input-field font-semibold"
                    />
                  )}
                </Field>

                <Field label={t('Kikomo cha Mkopo (TZS)', 'Credit Limit (TZS)')}>
                  <input
                    type="number"
                    value={operatorForm.creditLimit}
                    onChange={e => setOperatorForm({ ...operatorForm, creditLimit: e.target.value })}
                    className="input-field font-mono font-bold"
                  />
                </Field>
              </div>
            </div>

            {/* 2. Vessel Profile — Supports Selecting Existing Boat OR Creating New Boat */}
            <div className="p-3 sm:p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  {t('2. Taarifa za Boti ya Uvuvi', '2. Fishing Vessel (Boat)')}
                </span>
                <div className="grid grid-cols-2 bg-white border border-slate-200 p-0.5 rounded-lg text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setOperatorForm(prev => ({
                      ...prev,
                      boatMode: 'new',
                      existingBoatId: '',
                      boatName: '',
                      boatCode: `MT-${String(boats.length + 12).padStart(3, '0')}`,
                      boatReg: `TZ-MWZ-${String(boats.length + 12).padStart(3, '0')}`,
                    }))}
                    className={`px-2.5 py-1.5 rounded-md transition ${operatorForm.boatMode === 'new' ? 'bg-[#052d56] text-white' : 'text-slate-600'}`}
                  >
                    {t('Sajili Boti Mpya', 'New Boat')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const firstBoatId = operatorForm.existingBoatId || boats[0]?.id || ''
                      setOperatorForm(prev => ({ ...prev, boatMode: 'existing', existingBoatId: firstBoatId }))
                      if (firstBoatId) handleSelectExistingBoat(firstBoatId)
                    }}
                    className={`px-2.5 py-1.5 rounded-md transition ${operatorForm.boatMode === 'existing' ? 'bg-[#052d56] text-white' : 'text-slate-600'}`}
                  >
                    {t('Chagua Boti Iliyopo', 'Existing Boat')}
                  </button>
                </div>
              </div>

              {operatorForm.boatMode === 'existing' ? (
                <div className="space-y-2.5">
                  <Field label={t('Jina la Boti * (Chagua Iliyopo)', 'Boat Name * (Select Registered Vessel)')}>
                    <select
                      value={operatorForm.existingBoatId}
                      onChange={e => {
                        if (e.target.value === '__NEW_BOAT__') {
                          setOperatorForm(prev => ({ ...prev, boatMode: 'new', existingBoatId: '', boatName: '' }))
                        } else {
                          handleSelectExistingBoat(e.target.value)
                        }
                      }}
                      className="input-field font-bold"
                    >
                      {boats.map(b => (
                        <option key={b.id} value={b.id}>
                          {b.code || b.regNo} · {b.name} ({b.landingSite || SITES[0]})
                        </option>
                      ))}
                      <option value="__NEW_BOAT__">+ {t('Sajili Boti Mpya...', 'Register New Boat...')}</option>
                    </select>
                  </Field>

                  {(() => {
                    const picked = boats.find(b => b.id === operatorForm.existingBoatId)
                    if (!picked) return null
                    const existingCrewCount = getMergedBoatCrew(picked).length
                    return (
                      <div className="p-2.5 bg-white border border-blue-200 rounded-xl grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div>
                          <span className="text-slate-400 block">{t('Usajili', 'Reg #')}</span>
                          <b className="font-mono text-slate-900">{picked.regNo || picked.code}</b>
                        </div>
                        <div>
                          <span className="text-slate-400 block">{t('Injini', 'Engine')}</span>
                          <b className="text-slate-800 leading-snug break-words block">{picked.engine || '—'}</b>
                        </div>
                        <div>
                          <span className="text-slate-400 block">{t('Mwalo', 'Landing Site')}</span>
                          <b className="text-slate-800 leading-snug break-words block">{picked.landingSite || '—'}</b>
                        </div>
                        <div>
                          <span className="text-slate-400 block">{t('Mabaharia Sasa', 'Current Crew')}</span>
                          <b className="font-mono text-blue-800">{existingCrewCount} {t('wahudumu', 'members')}</b>
                        </div>
                      </div>
                    )
                  })()}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <Field label={t('Jina la Boti *', 'Boat Name *')}>
                      <input
                        type="text"
                        placeholder={t('mf. MV Ziwa Ushindi', 'e.g. MV Ziwa Ushindi')}
                        value={operatorForm.boatName}
                        onChange={e => setOperatorForm({ ...operatorForm, boatName: e.target.value })}
                        className="input-field font-bold"
                      />
                    </Field>
                    <Field label={t('Kodi ya Boti', 'Boat Code')}>
                      <input
                        type="text"
                        placeholder="MT-012"
                        value={operatorForm.boatCode}
                        onChange={e => setOperatorForm({ ...operatorForm, boatCode: e.target.value })}
                        className="input-field font-mono font-bold"
                      />
                    </Field>
                    <Field label={t('Namba ya Usajili *', 'Registration # *')}>
                      <input
                        type="text"
                        placeholder="TZ-MWZ-012"
                        value={operatorForm.boatReg}
                        onChange={e => setOperatorForm({ ...operatorForm, boatReg: e.target.value })}
                        className="input-field font-mono font-bold"
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Field label={t('Aina ya Injini', 'Engine Model')}>
                      <input
                        type="text"
                        list="fuel-engine-specs"
                        value={operatorForm.engine}
                        onChange={e => setOperatorForm({ ...operatorForm, engine: e.target.value })}
                        className="input-field"
                      />
                      <datalist id="fuel-engine-specs">
                        {ENGINE_SPECS.map(eng => <option key={eng} value={eng} />)}
                      </datalist>
                    </Field>
                    <Field label={t('Muundo wa Boti', 'Hull Type')}>
                      <input
                        type="text"
                        list="fuel-boat-types"
                        value={operatorForm.boatType}
                        onChange={e => setOperatorForm({ ...operatorForm, boatType: e.target.value })}
                        className="input-field"
                      />
                      <datalist id="fuel-boat-types">
                        {BOAT_TYPES.map(bt => <option key={bt} value={bt} />)}
                      </datalist>
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <Field label={t('Umiliki wa Boti', 'Ownership')}>
                      <select
                        value={operatorForm.ownerType}
                        onChange={e => setOperatorForm({ ...operatorForm, ownerType: e.target.value })}
                        className="input-field"
                      >
                        <option value="Company-managed">{t('Boti ya Kampuni', 'Company-managed')}</option>
                        <option value="Fisherman-owned">{t('Boti ya Mvuvi', 'Fisherman-owned')}</option>
                      </select>
                    </Field>
                    <Field label={t('Ujazo wa Tanki (L)', 'Tank Capacity (L)')}>
                      <input
                        type="number"
                        value={operatorForm.tankCapacity}
                        onChange={e => setOperatorForm({ ...operatorForm, tankCapacity: e.target.value })}
                        className="input-field font-mono"
                      />
                    </Field>
                    <Field label={t('Uwezo wa Samaki (kg)', 'Catch Capacity (kg)')}>
                      <input
                        type="number"
                        value={operatorForm.fishBoxCapacity}
                        onChange={e => setOperatorForm({ ...operatorForm, fishBoxCapacity: e.target.value })}
                        className="input-field font-mono"
                      />
                    </Field>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Assigned Crew Members Roster */}
            <div className="p-3 sm:p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-blue-950 uppercase tracking-wider block">
                    {t('3. Mabaharia wa Boti (Chini ya Nahodha)', '3. Assigned Boat Crew Members')}
                  </span>
                  <span className="text-[11px] text-blue-800">
                    {t(
                      `Mabaharia watasajiliwa moja kwa moja chini ya ${operatorForm.name || 'Nahodha'} kwenye moduli zote.`,
                      `Crew added here appear automatically in Crew, Fleet & Boat Accounts.`
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAddCrewInput}
                  className="px-3 py-1.5 rounded-lg bg-[#052d56] hover:bg-blue-900 text-white font-bold text-xs inline-flex items-center justify-center gap-1 shadow-sm shrink-0"
                >
                  <Plus size={13} /> {t('Ongeza Baharia', 'Add Crew')}
                </button>
              </div>

              <div className="space-y-2">
                {operatorForm.crewMembers.map((member, idx) => (
                  <div key={idx} className="p-2.5 bg-white rounded-xl border border-blue-100 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-4">
                      <span className="text-[10px] text-slate-500 block font-semibold mb-0.5">{t('Jina la Baharia', 'Crew Name')}</span>
                      <input
                        type="text"
                        placeholder={t('mf. Hamisi Juma', 'e.g. Hamisi Juma')}
                        value={member.name}
                        onChange={e => handleUpdateCrewField(idx, 'name', e.target.value)}
                        className="input-field text-xs font-semibold"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <span className="text-[10px] text-slate-500 block font-semibold mb-0.5">{t('Wadhifa Botini', 'Role on Vessel')}</span>
                      <select
                        value={member.role}
                        onChange={e => handleUpdateCrewField(idx, 'role', e.target.value)}
                        className="input-field text-xs"
                      >
                        {CREW_ROLES.map(r => (
                          <option key={r.value} value={r.value}>{t(r.sw, r.en)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <div className="flex justify-between items-center mb-0.5">
                        <span className="text-[10px] text-slate-500 font-semibold">{t('Namba ya Simu', 'Phone')}</span>
                        {operatorForm.crewMembers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCrewInput(idx)}
                            className="text-rose-600 hover:text-rose-800 text-[11px] font-bold"
                          >
                            {t('Ondoa', 'Remove')}
                          </button>
                        )}
                      </div>
                      <input
                        type="tel"
                        placeholder="0754 000 000"
                        value={member.phone}
                        onChange={e => handleUpdateCrewField(idx, 'phone', e.target.value)}
                        className="input-field text-xs font-mono"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCreateAccountModal(false)}
                className="btn-secondary justify-center"
              >
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={submitOperatorCreateAccount}
                disabled={!canSubmitOperator}
                className="btn-primary bg-[#052d56] hover:bg-blue-900 font-bold justify-center disabled:opacity-50"
              >
                <Check size={16} /> {t('Thibitisha & Sajili', 'Confirm & Save')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 6. MODAL: FISHERMAN ACCOUNT WITH CREW MEMBERS & LEDGER */}
      {selectedFisherman && (() => {
        const statement = supAccountStatement(s, selectedFisherman.id)
        const boat = getBoatForSupplier(selectedFisherman)
        const crewList = getMergedBoatCrew(boat)
        const supIssues = issues.filter(x => x.supId === selectedFisherman.id)
        const supBatches = (s.batches || []).filter(b => b.sup === selectedFisherman.id)
        const supSettlements = settlements.filter(st => st.supId === selectedFisherman.id)
        const totalKgDelivered = supBatches.reduce((sum, b) => sum + (+b.kg || 0), 0)

        return (
          <Modal
            title={t('Wasifu wa Akaunti ya Mvuvi', 'Fisherman Account Profile')}
            subtitle={`${selectedFisherman.name} · ${selectedFisherman.no || ''}`}
            onClose={() => setSelectedFisherman(null)}
            maxWidth="max-w-3xl"
          >
            <div className="flex flex-col gap-3.5 text-xs">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#052d56] text-white font-black text-base flex items-center justify-center shrink-0">
                    {(selectedFisherman.name || 'MV').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 m-0 leading-snug break-words">{selectedFisherman.name}</h3>
                      <Badge variant="green">{t('Akaunti Hai', 'Active Account')}</Badge>
                    </div>
                    <span className="text-xs text-slate-500 font-mono block mt-0.5 leading-snug break-words">
                      {selectedFisherman.no || '—'} · {selectedFisherman.phone || '—'}
                    </span>
                    <span className="text-[11px] text-slate-500 block leading-snug break-words">{selectedFisherman.site || boat?.landingSite || '—'}</span>
                  </div>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <span className="text-[10px] text-slate-400 block uppercase font-semibold">{t('Boti Iliyosajiliwa', 'Registered Vessel')}</span>
                  <b className="text-xs sm:text-sm font-mono text-slate-900 block">
                    {boat ? `${boat.name} (${boat.code || boat.regNo})` : (selectedFisherman.boat || t('Haijasajiliwa', 'Not Linked'))}
                  </b>
                  <button
                    type="button"
                    onClick={() => {
                      const sup = selectedFisherman
                      setSelectedFisherman(null)
                      setFullAccountTarget({
                        sup,
                        supId: sup.id,
                        boatId: boat?.id || '',
                        name: sup.name,
                        phone: sup.phone,
                        nida: sup.nida,
                      })
                    }}
                    className="mt-1 text-[11px] font-bold text-blue-700 hover:underline inline-flex items-center gap-1"
                  >
                    <ExternalLink size={11} /> {t('Fungua Akaunti Kamili (Login & Miamala)', 'Open Full Account (Login & Ledger)')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="min-w-0 p-2.5 bg-red-50/80 border border-red-200 rounded-xl text-center">
                  <span className="text-[10px] uppercase font-bold text-red-700 block leading-tight break-words">{t('Deni la Mafuta', 'Fuel Debt')}</span>
                  <b className="text-xs sm:text-base font-mono font-bold text-red-700 block leading-tight break-words tabular-nums">{tzs(statement.fuelDebt)}</b>
                </div>

                <div className="min-w-0 p-2.5 bg-blue-50/80 border border-blue-200 rounded-xl text-center">
                  <span className="text-[10px] uppercase font-bold text-blue-700 block leading-tight break-words">{t('Samaki (kg)', 'Delivered')}</span>
                  <b className="text-xs sm:text-base font-mono font-bold text-blue-900 block leading-tight break-words tabular-nums">{f(totalKgDelivered)} kg</b>
                </div>

                <div className="min-w-0 p-2.5 bg-amber-50/80 border border-amber-200 rounded-xl text-center">
                  <span className="text-[10px] uppercase font-bold text-amber-800 block leading-tight break-words">{t('Salio Halisi', 'Net Position')}</span>
                  <b className="text-xs sm:text-base font-mono font-bold text-amber-900 block leading-tight break-words tabular-nums">
                    {statement.netBalance < 0 ? `-${tzs(Math.abs(statement.netBalance))}` : tzs(statement.netBalance)}
                  </b>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="border-b border-slate-200 flex items-center gap-3 overflow-x-auto no-scrollbar">
                {[
                  { id: 'crew', label: `${t('Mabaharia', 'Crew')} (${crewList.length})` },
                  { id: 'activity', label: t('Miamala', 'Activity') },
                  { id: 'fuel', label: t('Mafuta', 'Fuel') },
                  { id: 'fish', label: t('Samaki', 'Catches') },
                  { id: 'settlements', label: `${t('Makato', 'Settlements')} (${supSettlements.length})` },
                ].map(tb => (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setFishermanTab(tb.id)}
                    className={`pb-2 text-xs font-bold transition border-b-2 whitespace-nowrap shrink-0 ${
                      fishermanTab === tb.id ? 'border-[#052d56] text-[#052d56]' : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>

              {fishermanTab === 'crew' && (
                <div className="space-y-3">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <b className="text-xs text-slate-900 block">
                        {t('Boti:', 'Vessel:')} {boat ? `${boat.name} (${boat.code || boat.regNo})` : t('Haijaunganishwa', 'Not Linked')}
                      </b>
                      <span className="text-[11px] text-slate-500">{t('Nahodha:', 'Captain:')} {boat?.captain || selectedFisherman.name}</span>
                    </div>
                    {boat && (
                      <button
                        type="button"
                        onClick={() => openAddCrewModal(boat, selectedFisherman)}
                        className="btn-primary text-xs justify-center"
                      >
                        <Plus size={13} /> {t('Ongeza Baharia', 'Add Crew Member')}
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                    {crewList.map((c, idx) => (
                      <div key={idx} className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 shadow-sm">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center font-bold text-xs shrink-0">
                            {c.name.slice(0, 1)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <b className="text-xs text-slate-900 leading-snug break-words">{c.name}</b>
                              <span className="px-2 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700 font-semibold">
                                {c.role}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500 font-mono block mt-0.5 leading-snug break-words">
                              {c.phone || '-'} · NIDA: {c.nida || t('Imethibitishwa', 'Verified')}
                            </span>
                          </div>
                        </div>
                        <Badge variant="green">{t('Hai', 'Active')}</Badge>
                      </div>
                    ))}
                    {crewList.length === 0 && (
                      <div className="text-center py-6 text-slate-400 text-xs">
                        {t('Hakuna mabaharia waliosajiliwa bado.', 'No crew members registered yet.')}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {fishermanTab === 'activity' && (
                <>
                  <div className="md:hidden space-y-2 max-h-56 overflow-y-auto">
                    {supIssues.map(it => (
                      <div key={it.id} className="p-2.5 rounded-xl border border-slate-200 bg-white flex justify-between items-center text-xs">
                        <div>
                          <b className="text-slate-900 block">{t('Mafuta', 'Fuel Issue')} ({it.litres} L {it.fuel})</b>
                          <span className="font-mono text-slate-400">{it.date}</span>
                        </div>
                        <b className="font-mono text-red-600 tabular-nums">-{tzs(it.total)}</b>
                      </div>
                    ))}
                    {(s.fuelPayments || []).filter(p => p.supId === selectedFisherman.id).map(p => (
                      <div key={p.id} className="p-2.5 rounded-xl border border-slate-200 bg-white flex justify-between items-center text-xs">
                        <div>
                          <b className="text-slate-900 block">{t('Malipo ya Taslimu', 'Cash Payment')} ({p.m})</b>
                          <span className="font-mono text-slate-400">{p.date}</span>
                        </div>
                        <b className="font-mono text-emerald-700 tabular-nums">+{tzs(p.amt)}</b>
                      </div>
                    ))}
                    {supSettlements.map(st => (
                      <div key={st.id} className="p-2.5 rounded-xl border border-slate-200 bg-white flex justify-between items-center text-xs">
                        <div>
                          <b className="text-slate-900 block">{t('Makato ya Samaki', 'Catch Settlement')} ({st.no})</b>
                          <span className="font-mono text-slate-400">{st.date}</span>
                        </div>
                        <b className="font-mono text-emerald-700 tabular-nums">+{tzs(st.fuelDeducted)}</b>
                      </div>
                    ))}
                  </div>
                  <div className="hidden md:block">
                    <DataTable
                      data={[
                        ...supIssues.map(it => ({
                          id: `fi-${it.id}`,
                          date: it.date,
                          desc: `${t('Mafuta', 'Fuel Issue')} (${it.litres} L ${it.fuel})`,
                          debit: it.total,
                          credit: 0,
                        })),
                        ...(s.fuelPayments || [])
                          .filter(p => p.supId === selectedFisherman.id)
                          .map(p => ({
                            id: `fp-${p.id}`,
                            date: p.date,
                            desc: `${t('Malipo ya Taslimu', 'Cash Payment')} (${p.m})`,
                            debit: 0,
                            credit: p.amt,
                          })),
                        ...supSettlements.map(st => ({
                          id: `st-${st.id}`,
                          date: st.date,
                          desc: `${t('Makato ya Samaki', 'Catch Settlement Deduction')} (${st.no})`,
                          debit: 0,
                          credit: st.fuelDeducted || 0,
                        })),
                      ]}
                      getRowId={r => r.id}
                      showFilters={false}
                      compact
                      pageSize={5}
                      columns={[
                        {
                          id: 'date',
                          header: t('Tarehe', 'Date'),
                          accessorKey: 'date',
                          cell: ({ row }) => <span className="font-mono text-xs text-slate-600">{row.original.date}</span>,
                        },
                        {
                          id: 'desc',
                          header: t('Maelezo', 'Description'),
                          accessorKey: 'desc',
                        },
                        {
                          id: 'debit',
                          header: t('Deni (TZS)', 'Debit (TZS)'),
                          meta: { align: 'right', nowrap: true },
                          accessorKey: 'debit',
                          cell: ({ row }) =>
                            row.original.debit > 0 ? (
                              <span className="font-mono text-red-600 font-bold tabular-nums">{tzs(row.original.debit)}</span>
                            ) : (
                              <span className="font-mono text-slate-400">-</span>
                            ),
                        },
                        {
                          id: 'credit',
                          header: t('Malipo (TZS)', 'Credit (TZS)'),
                          meta: { align: 'right', nowrap: true },
                          accessorKey: 'credit',
                          cell: ({ row }) =>
                            row.original.credit > 0 ? (
                              <span className="font-mono text-emerald-700 font-bold tabular-nums">{tzs(row.original.credit)}</span>
                            ) : (
                              <span className="font-mono text-slate-400">-</span>
                            ),
                        },
                      ]}
                    />
                  </div>
                </>
              )}

              {fishermanTab === 'fuel' && (
                <>
                  <div className="md:hidden space-y-2 max-h-56 overflow-y-auto">
                    {supIssues.map(it => (
                      <div key={it.id} className="p-2.5 rounded-xl border border-slate-200 bg-white flex justify-between items-center text-xs">
                        <div>
                          <b className="font-mono text-blue-900 block">{it.no} · {it.litres} L</b>
                          <span className="text-slate-500">{it.date} · {it.arrangement}</span>
                        </div>
                        <div className="text-right">
                          <b className="font-mono text-slate-900 block tabular-nums">{tzs(it.total)}</b>
                          <span className="font-mono text-emerald-700 tabular-nums">{t('Lipwa:', 'Paid:')} {tzs(it.paid)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden md:block">
                    <DataTable
                      data={supIssues}
                      getRowId={r => r.id}
                      showFilters={false}
                      compact
                      pageSize={5}
                      columns={[
                        {
                          id: 'no',
                          header: t('Risiti #', 'Receipt #'),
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
                          id: 'litres',
                          header: t('Lita', 'Litres'),
                          meta: { align: 'right', nowrap: true },
                          accessorKey: 'litres',
                          cell: ({ row }) => <span className="font-mono tabular-nums">{row.original.litres} L</span>,
                        },
                        {
                          id: 'total',
                          header: t('Jumla', 'Total'),
                          meta: { align: 'right', nowrap: true },
                          accessorKey: 'total',
                          cell: ({ row }) => <span className="font-mono font-bold tabular-nums">{tzs(row.original.total)}</span>,
                        },
                        {
                          id: 'paid',
                          header: t('Imelipwa', 'Paid'),
                          meta: { align: 'right', nowrap: true },
                          accessorKey: 'paid',
                          cell: ({ row }) => <span className="font-mono text-emerald-700 tabular-nums">{tzs(row.original.paid)}</span>,
                        },
                        {
                          id: 'arrangement',
                          header: t('Utaratibu', 'Arrangement'),
                          accessorKey: 'arrangement',
                          cell: ({ row }) => <Badge variant="blue">{row.original.arrangement}</Badge>,
                        },
                      ]}
                    />
                  </div>
                </>
              )}

              {fishermanTab === 'fish' && (
                <>
                  <div className="md:hidden space-y-2 max-h-56 overflow-y-auto">
                    {supBatches.map(b => (
                      <div key={b.id} className="p-2.5 rounded-xl border border-slate-200 bg-white flex justify-between items-center text-xs">
                        <div>
                          <b className="text-slate-900 block">{spLabel(b.sp)} · {f(b.kg)} kg</b>
                          <span className="font-mono text-slate-500">{b.no} · {b.date}</span>
                        </div>
                        <b className="font-mono text-slate-900 tabular-nums">{tzs(b.kg * b.price)}</b>
                      </div>
                    ))}
                  </div>
                  <div className="hidden md:block">
                    <DataTable
                      data={supBatches}
                      getRowId={r => r.id}
                      showFilters={false}
                      compact
                      pageSize={5}
                      columns={[
                        {
                          id: 'no',
                          header: t('Mzigo #', 'Batch #'),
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
                          header: t('Aina ya Samaki', 'Species'),
                          accessorFn: b => spLabel(b.sp),
                        },
                        {
                          id: 'kg',
                          header: t('Uzito', 'Weight'),
                          meta: { align: 'right', nowrap: true },
                          accessorKey: 'kg',
                          cell: ({ row }) => <span className="font-mono font-bold tabular-nums">{f(row.original.kg)} kg</span>,
                        },
                        {
                          id: 'value',
                          header: t('Thamani', 'Purchase Value'),
                          meta: { align: 'right', nowrap: true },
                          accessorFn: b => b.kg * b.price,
                          cell: ({ getValue }) => <span className="font-mono text-slate-900 font-bold tabular-nums">{tzs(getValue())}</span>,
                        },
                      ]}
                    />
                  </div>
                </>
              )}

              {fishermanTab === 'settlements' && (
                <>
                  <div className="md:hidden space-y-2 max-h-56 overflow-y-auto">
                    {supSettlements.map(st => (
                      <div key={st.id} className="p-2.5 rounded-xl border border-slate-200 bg-white flex justify-between items-center text-xs">
                        <div>
                          <b className="font-mono text-blue-900 block">{st.no} · {st.method}</b>
                          <span className="text-slate-500">{st.date} · {t('Mafuta:', 'Fuel:')} -{tzs(st.fuelDeducted)}</span>
                        </div>
                        <b className="font-mono text-emerald-700 tabular-nums">{tzs(st.netPayable)}</b>
                      </div>
                    ))}
                    {supSettlements.length === 0 && (
                      <div className="text-center py-4 text-slate-400">
                        {t('Hakuna makato ya samaki yaliyorekodiwa bado.', 'No cross-settlement vouchers recorded for this fisherman yet.')}
                      </div>
                    )}
                  </div>
                  <div className="hidden md:block">
                    <DataTable
                      data={supSettlements}
                      getRowId={r => r.id}
                      showFilters={false}
                      compact
                      pageSize={5}
                      emptyText={t('Hakuna makato ya samaki yaliyorekodiwa bado.', 'No cross-settlement vouchers recorded for this fisherman yet.')}
                      columns={[
                        {
                          id: 'no',
                          header: t('Makato #', 'Settlement #'),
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
                          id: 'fishTotal',
                          header: t('Thamani ya Samaki', 'Fish Value'),
                          meta: { align: 'right', nowrap: true },
                          accessorKey: 'fishTotal',
                          cell: ({ row }) => <span className="font-mono tabular-nums">{tzs(row.original.fishTotal)}</span>,
                        },
                        {
                          id: 'fuelDeducted',
                          header: t('Mafuta Yaliyokatwa', 'Fuel Deducted'),
                          meta: { align: 'right', nowrap: true },
                          accessorKey: 'fuelDeducted',
                          cell: ({ row }) => <span className="font-mono text-red-600 font-bold tabular-nums">-{tzs(row.original.fuelDeducted)}</span>,
                        },
                        {
                          id: 'netPayable',
                          header: t('Malipo Halisi', 'Net Paid'),
                          meta: { align: 'right', nowrap: true },
                          accessorKey: 'netPayable',
                          cell: ({ row }) => <span className="font-mono text-emerald-700 font-bold tabular-nums">{tzs(row.original.netPayable)}</span>,
                        },
                        {
                          id: 'method',
                          header: t('Njia', 'Method'),
                          accessorKey: 'method',
                          cell: ({ row }) => <Badge variant="blue">{row.original.method}</Badge>,
                        },
                      ]}
                    />
                  </div>
                </>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <span className="font-bold text-slate-900">
                  {t('Deni la Mafuta:', 'Outstanding Fuel Debt:')} <b className="font-mono text-red-600 tabular-nums">{tzs(statement.fuelDebt)}</b>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedFisherman(null)}
                  className="btn-secondary text-xs justify-center w-full sm:w-auto"
                >
                  {t('Funga', 'Close')}
                </button>
              </div>
            </div>
          </Modal>
        )
      })()}

      {/* 7. MODAL: ADD CREW MEMBER TO BOAT */}
      {newCrewModal && (
        <Modal
          title={t('Ongeza Baharia Kwenye Boti', 'Add Crew Member to Vessel')}
          subtitle={`${t('Inapangiwa', 'Assigning to')} ${selectedBoatForCrew?.name || t('Boti', 'Vessel')} (${selectedBoatForCrew?.code || selectedBoatForCrew?.regNo || ''})`}
          onClose={() => setNewCrewModal(false)}
          maxWidth="max-w-lg"
        >
          <div className="flex flex-col gap-3 text-xs">
            <Field label={t('Jina Kamili la Baharia *', 'Crew Member Full Name *')}>
              <input
                type="text"
                placeholder={t('mf. Bakari Ally', 'e.g. Bakari Ally')}
                value={newCrew.name}
                onChange={e => setNewCrew({ ...newCrew, name: e.target.value })}
                className="input-field font-bold"
              />
            </Field>

            <Field label={t('Wadhifa Kwenye Boti *', 'Role on Vessel *')}>
              <select
                value={newCrew.role}
                onChange={e => setNewCrew({ ...newCrew, role: e.target.value })}
                className="input-field font-medium"
              >
                {CREW_ROLES.map(r => (
                  <option key={r.value} value={r.value}>{t(r.sw, r.en)}</option>
                ))}
              </select>
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Field label={t('Namba ya Simu (M-Pesa)', 'Phone Number (M-Pesa)')}>
                <input
                  type="tel"
                  placeholder="0754 123 456"
                  value={newCrew.phone}
                  onChange={e => setNewCrew({ ...newCrew, phone: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>
              <Field label={t('Kitambulisho cha Taifa (NIDA)', 'National ID (NIDA)')}>
                <input
                  type="text"
                  placeholder="19920518-XXXXX"
                  value={newCrew.nida}
                  onChange={e => setNewCrew({ ...newCrew, nida: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>
            </div>

            <Field label={t('Mtu wa Karibu (Dharura Ziwani)', 'Next of Kin Contact (Safety at Lake)')}>
              <input
                type="text"
                placeholder={t('Jina na Simu (mf. Asha Ally - 0714 000 111)', 'Name & Phone (e.g. Asha Ally - 0714 000 111)')}
                value={newCrew.kin}
                onChange={e => setNewCrew({ ...newCrew, kin: e.target.value })}
                className="input-field"
              />
            </Field>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setNewCrewModal(false)}
                className="btn-secondary justify-center"
              >
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={submitAddCrewToExistingBoat}
                disabled={!newCrew.name.trim()}
                className="btn-primary justify-center"
              >
                {t('Hifadhi Baharia', 'Save Crew Member')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 8. MODAL: FUEL PURCHASE (FROM SUPPLIER) */}
      {purchaseModalOpen && (
        <Modal
          title={t('Manunuzi ya Mafuta (Kutoka kwa Msambazaji)', 'Fuel Purchase (From Bulk Supplier)')}
          subtitle={t('Kupokea mafuta ya jumla kwenye matanki ya kampuni', 'Bulk delivery intake into company storage dispensary tanks')}
          onClose={() => setPurchaseModalOpen(false)}
        >
          <div className="flex flex-col gap-3.5 text-xs">
            <Field
              label={t('Msambazaji wa Mafuta *', 'Fuel Supplier *')}
              hint={
                <button
                  type="button"
                  onClick={() => setPurchaseForm(prev => ({ ...prev, supMode: prev.supMode === 'new' ? 'existing' : 'new' }))}
                  className="text-blue-700 hover:underline font-bold text-[11px]"
                >
                  {purchaseForm.supMode === 'new' ? t('Chagua aliyepo', 'Pick existing') : t('+ Msambazaji Mpya', '+ New Supplier')}
                </button>
              }
            >
              {purchaseForm.supMode === 'existing' ? (
                <select
                  value={purchaseForm.supName}
                  onChange={e => {
                    if (e.target.value === '__NEW_SUP__') {
                      setPurchaseForm({ ...purchaseForm, supMode: 'new', newSupName: '' })
                    } else {
                      setPurchaseForm({ ...purchaseForm, supName: e.target.value })
                    }
                  }}
                  className="input-field font-bold"
                >
                  {fuelSupplierOptions.map(supName => (
                    <option key={supName} value={supName}>{supName}</option>
                  ))}
                  <option value="__NEW_SUP__">+ {t('Sajili Msambazaji Mpya...', 'New Fuel Supplier...')}</option>
                </select>
              ) : (
                <input
                  type="text"
                  placeholder={t('Andika jina la msambazaji mpya...', 'Enter new fuel supplier name...')}
                  value={purchaseForm.newSupName}
                  onChange={e => setPurchaseForm({ ...purchaseForm, newSupName: e.target.value })}
                  className="input-field font-bold"
                />
              )}
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('Tarehe ya Manunuzi', 'Purchase Date')}>
                <input
                  type="text"
                  value={purchaseForm.date}
                  onChange={e => setPurchaseForm({ ...purchaseForm, date: e.target.value })}
                  className="input-field font-medium"
                />
              </Field>
              <Field label={t('Tanki la Kuhifadhia', 'Destination Tank')}>
                <select
                  value={purchaseForm.tankId}
                  onChange={e => {
                    const tk = tanks.find(x => x.id === e.target.value)
                    setPurchaseForm({
                      ...purchaseForm,
                      tankId: e.target.value,
                      fuel: tk?.fuel || 'Petrol',
                      costPerL: String(tk?.buyPrice || purchaseForm.costPerL),
                      sellPrice: String(tk?.sellPrice || purchaseForm.sellPrice),
                    })
                  }}
                  className="input-field font-medium"
                >
                  {tanks.map(tk => (
                    <option key={tk.id} value={tk.id}>
                      {tk.name} ({tk.location})
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('Kiasi (Lita) *', 'Quantity (Litres) *')}>
                <input
                  type="number"
                  min="1"
                  value={purchaseForm.litres}
                  onChange={e => setPurchaseForm({ ...purchaseForm, litres: e.target.value })}
                  className="input-field font-mono font-bold"
                />
              </Field>
              <Field label={t('Bei ya Kununulia / Lita (TZS) *', 'Purchase Price / Litre (TZS) *')}>
                <input
                  type="number"
                  min="0"
                  value={purchaseForm.costPerL}
                  onChange={e => setPurchaseForm({ ...purchaseForm, costPerL: e.target.value })}
                  className="input-field font-mono"
                />
              </Field>
            </div>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] text-emerald-800 font-semibold block uppercase">{t('Jumla ya Gharama', 'Total Cost')}</span>
                <b className="text-lg font-black font-mono text-emerald-950 tabular-nums block leading-tight break-words">
                  {tzs((+purchaseForm.litres || 0) * (+purchaseForm.costPerL || 0))}
                </b>
              </div>
              <Badge variant="blue">{purchaseForm.fuel === 'Petrol' ? t('Petroli', 'Petrol') : t('Dizeli', 'Diesel')}</Badge>
            </div>

            <Field label={t('Hali ya Malipo', 'Payment Status')}>
              <div className="grid grid-cols-3 gap-2">
                {['Paid', 'Partial', 'Pending'].map(st => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPurchaseForm({ ...purchaseForm, status: st })}
                    className={`min-h-[40px] px-1.5 py-1.5 rounded-lg border text-center text-[11px] sm:text-xs font-bold leading-tight break-words transition ${
                      purchaseForm.status === st ? 'bg-[#052d56] text-white border-[#052d56]' : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {st === 'Paid' ? t('Imelipwa', 'Paid') : st === 'Partial' ? t('Nusu', 'Partial') : t('Inasubiri', 'Pending')}
                  </button>
                ))}
              </div>
            </Field>

            <Field label={t('Namba ya Hati ya Kupokelea', 'Delivery Note Reference')}>
              <input
                type="text"
                value={purchaseForm.docRef}
                onChange={e => setPurchaseForm({ ...purchaseForm, docRef: e.target.value })}
                className="input-field font-mono"
              />
            </Field>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPurchaseModalOpen(false)}
                className="btn-secondary justify-center"
              >
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={submitFuelPurchase}
                className="btn-primary justify-center"
              >
                {t('Hifadhi & Jaza Tanki', 'Save & Restock')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 9. MODAL: CROSS-SETTLEMENT (FISH & FUEL) */}
      {settlementModalOpen && (
        <Modal
          title={t('Makato ya Samaki & Deni la Mafuta', 'Settlement (Fish & Fuel Deduction)')}
          subtitle={t('Kukata deni la mafuta kutoka kwenye malipo ya samaki', 'Cross-settlement and fuel credit recovery from catch payout')}
          onClose={() => setSettlementModalOpen(false)}
        >
          <div className="flex flex-col gap-3.5 text-xs">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col gap-2">
              <span className="text-xs font-bold text-slate-900 block">{t('Taarifa za Manunuzi ya Samaki', 'Fish Purchase Details')}</span>
              {samplePurchases.length > 0 ? (
                <>
                  <Field label={t('Chagua Mzigo wa Samaki Ulioletwa', 'Select Catch Batch Landed')}>
                    <select
                      value={selectedBatch?.id || ''}
                      onChange={e => setSelectedPurId(e.target.value)}
                      className="input-field font-medium"
                    >
                      {samplePurchases.map(b => (
                        <option key={b.id} value={b.id}>
                          {b.pur || b.no} · {spLabel(b.sp)} ({f(b.kg)} kg) · {tzs(tot(b))}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <div className="space-y-1 pt-1 text-slate-700">
                    <div className="flex justify-between gap-2">
                      <span>{t('Mvuvi:', 'Fisherman:')}</span>
                      <b className="text-slate-900 text-right">{settleSup?.name || '—'} ({settleSup?.no || '—'})</b>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>{t('Aina ya Samaki:', 'Fish Species:')}</span>
                      <b>{spLabel(selectedBatch?.sp || 'Nile Perch')}</b>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>{t('Uzito:', 'Quantity:')}</span>
                      <b className="font-mono tabular-nums">{f(selectedBatch?.kg || 0)} kg</b>
                    </div>
                    <div className="flex justify-between gap-2 border-t border-slate-200 pt-1 font-bold">
                      <span>{t('Jumla ya Thamani ya Samaki:', 'Gross Purchase Value:')}</span>
                      <span className="font-mono text-blue-950 tabular-nums">{tzs(settleFishValue)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>{t('Iliyolipwa Hadi Sasa:', 'Already Paid:')}</span>
                      <b className="font-mono text-emerald-700 tabular-nums">{tzs(settlePaid)}</b>
                    </div>
                    <div className="flex justify-between gap-2 font-bold">
                      <span>{t('Salio la Manunuzi:', 'Purchase Balance:')}</span>
                      <b className={`font-mono tabular-nums ${settleOutstanding > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{tzs(settleOutstanding)}</b>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-4 text-slate-500">
                  {t('Hakuna mizigo ya samaki inayopatikana kwa makato kwa sasa.', 'No catch batches available for cross-settlement yet.')}
                </div>
              )}
            </div>

            <div className="p-3 bg-red-50/70 border border-red-200 rounded-xl flex justify-between items-center gap-2">
              <div>
                <span className="text-red-700 font-bold block">{t('Deni la Mafuta', 'Fuel Debt Summary')}</span>
                <span className="text-slate-500 text-[11px]">{t('Deni linalodaiwa kwa mvuvi huyu', 'Active debt owed by this fisherman')}</span>
              </div>
              <b className="text-base font-mono font-bold text-red-700 tabular-nums shrink-0">{tzs(settleFuelDebt)}</b>
            </div>

            <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl flex flex-col gap-1.5">
              <span className="text-xs font-bold text-emerald-950 block">{t('Hesabu ya Makato', 'Settlement Calculation')}</span>
              <div className="flex justify-between text-slate-700">
                <span>{t('Salio la Manunuzi:', 'Purchase Balance:')}</span>
                <b className="font-mono tabular-nums">{tzs(settleOutstanding)}</b>
              </div>
              <div className="flex justify-between text-red-700 font-semibold">
                <span>{t('Toa: Deni la Mafuta:', 'Less: Fuel Debt Deduction:')}</span>
                <b className="font-mono tabular-nums">-{tzs(settleDeduction)}</b>
              </div>
              <div className="flex justify-between text-emerald-800 font-semibold">
                <span>{t('Malipo ya Taslimu Sasa:', 'Cash Paid Now:')}</span>
                <b className="font-mono tabular-nums">{tzs(settlePayNow)}</b>
              </div>
              <div className="flex justify-between border-t border-emerald-300 pt-1.5 text-sm font-bold text-emerald-950">
                <span>{t('Salio Baada ya Makato:', 'Balance After Settlement:')}</span>
                <b className="font-mono text-emerald-800 tabular-nums">{tzs(Math.max(0, settleOutstanding - settleDeduction - settlePayNow))}</b>
              </div>
              <div className="flex justify-between border-t border-emerald-300 pt-1.5 text-xs font-semibold text-red-700">
                <span>{t('Deni la Mafuta Lililobaki:', 'Remaining Fuel Debt:')}</span>
                <b className="font-mono tabular-nums">{tzs(Math.max(0, settleFuelDebt - settleDeduction))}</b>
              </div>
              {selectedBatch && settleOutstanding <= 0 && (
                <div className="p-2 bg-white border border-amber-200 rounded text-[11px] text-amber-900">
                  {t('Manunuzi haya tayari yamelipwa kikamilifu; hakuna salio la kukata wala kulipa.', 'This purchase is already fully settled; there is no balance left to deduct or pay.')}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-between items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSettlementModalOpen(false)}
                className="btn-secondary justify-center"
              >
                {t('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={submitCrossSettlement}
                disabled={!settleCanSubmit}
                className="btn-primary bg-emerald-600 hover:bg-emerald-700 font-bold justify-center disabled:opacity-50"
              >
                <Check size={16} /> {t('Thibitisha Makato', 'Confirm Settlement')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 10. MODAL: PROFIT MARGIN & UNIT ECONOMICS BREAKDOWN */}
      {marginModalOpen && (
        <Modal
          title={t('Uchambuzi wa Faida ya Mafuta', 'Fuel Margin & Profitability Analysis')}
          subtitle={t('Bei ya kununua dhidi ya bei ya kuuza, na mchango wa faida', 'Unit economics, buy vs sell spreads, and net gross profit contribution')}
          onClose={() => setMarginModalOpen(false)}
        >
          <div className="flex flex-col gap-4 text-xs">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2">
              <div>
                <span className="text-amber-800 font-semibold block uppercase text-[10px]">{t('Wastani wa Faida kwa Lita', 'Average Fuel Spread')}</span>
                <b className="text-base sm:text-lg font-mono font-bold text-amber-950 tabular-nums">
                  {tzs(totalLitresDispensed > 0 ? Math.round(totalMargin / totalLitresDispensed) : petrolSpread)} / {t('Lita', 'Litre')}
                </b>
              </div>
              <Badge variant="amber">{marginPct}% {t('Faida Halisi', 'Net Margin')}</Badge>
            </div>

            <div className="md:hidden space-y-2">
              <div className="mobile-card flex items-center justify-between">
                <div>
                  <Badge variant="amber">{t('Petroli', 'Petrol')}</Badge>
                  <span className="text-[11px] text-slate-500 block mt-1">{f(petrolLitresIssued)} L · +{tzs(petrolSpread)}/L</span>
                </div>
                <b className="font-mono text-emerald-700 tabular-nums">{tzs(petrolMargin)}</b>
              </div>
              <div className="mobile-card flex items-center justify-between">
                <div>
                  <Badge variant="blue">{t('Dizeli', 'Diesel')}</Badge>
                  <span className="text-[11px] text-slate-500 block mt-1">{f(dieselLitresIssued)} L · +{tzs(dieselSpread)}/L</span>
                </div>
                <b className="font-mono text-emerald-700 tabular-nums">{tzs(dieselMargin)}</b>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between font-bold">
                <span className="text-emerald-950">{t('Jumla ya Faida Halisi', 'Total Net Profit')}</span>
                <span className="font-mono text-emerald-800 tabular-nums">{tzs(totalMargin)}</span>
              </div>
            </div>

            <div className="hidden md:block">
              <DataTable
                data={[
                  {
                    id: 'petrol',
                    label: t('Petroli', 'Petrol'),
                    variant: 'amber',
                    buy: petrolBuyPrice,
                    sell: petrolSellPrice,
                    spread: petrolSpread,
                    litres: petrolLitresIssued,
                    margin: petrolMargin,
                  },
                  {
                    id: 'diesel',
                    label: t('Dizeli', 'Diesel'),
                    variant: 'blue',
                    buy: dieselBuyPrice,
                    sell: dieselSellPrice,
                    spread: dieselSpread,
                    litres: dieselLitresIssued,
                    margin: dieselMargin,
                  },
                ]}
                getRowId={r => r.id}
                showFilters={false}
                compact
                columns={[
                  {
                    id: 'product',
                    header: t('Bidhaa', 'Product'),
                    accessorKey: 'label',
                    cell: ({ row }) => <Badge variant={row.original.variant}>{row.original.label}</Badge>,
                  },
                  {
                    id: 'buy',
                    header: t('Bei ya Kununua / L', 'Supplier Cost / L'),
                    meta: { align: 'right', nowrap: true },
                    accessorKey: 'buy',
                    cell: ({ row }) => <span className="font-mono tabular-nums">{tzs(row.original.buy)}</span>,
                  },
                  {
                    id: 'sell',
                    header: t('Bei ya Pampu / L', 'Pump Sell / L'),
                    meta: { align: 'right', nowrap: true },
                    accessorKey: 'sell',
                    cell: ({ row }) => <span className="font-mono font-bold text-blue-900 tabular-nums">{tzs(row.original.sell)}</span>,
                  },
                  {
                    id: 'spread',
                    header: t('Faida / L', 'Spread / L'),
                    meta: { align: 'right', nowrap: true },
                    accessorKey: 'spread',
                    cell: ({ row }) => <span className="font-mono text-emerald-700 font-bold tabular-nums">+{tzs(row.original.spread)}</span>,
                  },
                  {
                    id: 'litres',
                    header: t('Lita Zilizotolewa', 'Litres Issued'),
                    meta: { align: 'right', nowrap: true },
                    accessorKey: 'litres',
                    cell: ({ row }) => <span className="font-mono tabular-nums">{f(row.original.litres)} L</span>,
                  },
                  {
                    id: 'margin',
                    header: t('Faida Ghafi', 'Gross Profit'),
                    meta: { align: 'right', nowrap: true },
                    accessorKey: 'margin',
                    cell: ({ row }) => <span className="font-mono font-bold text-emerald-800 tabular-nums">{tzs(row.original.margin)}</span>,
                  },
                ]}
                footer={
                  <tr className="bg-slate-50 font-bold border-t border-slate-200">
                    <td />
                    <td colSpan={4} className="py-2.5 px-3 text-slate-900">{t('Jumla ya Faida Halisi', 'Total Net Profit Contribution')}</td>
                    <td className="font-mono tabular-nums text-right py-2.5 px-3">{f(totalLitresDispensed)} L</td>
                    <td className="font-mono text-emerald-800 text-sm tabular-nums text-right py-2.5 px-3">{tzs(totalMargin)}</td>
                  </tr>
                }
              />
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setMarginModalOpen(false)}
                className="btn-primary w-full sm:w-auto justify-center"
              >
                {t('Funga Uchambuzi', 'Close Analysis')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Unified Individual Fisherman Account Modal */}
      <FishermanAccountModal
        accountTarget={fullAccountTarget}
        onClose={() => setFullAccountTarget(null)}
        onOpenBoat={(bId, subTab) => {
          if (!bId) return
          try {
            sessionStorage.setItem('ft_open_boat', JSON.stringify({ boatId: bId, tab: subTab || 'overview' }))
          } catch {}
          window.dispatchEvent(new CustomEvent('aquacatch:open-boat', { detail: { boatId: bId, tab: subTab || 'overview' } }))
          go?.('fleet')
        }}
      />
    </div>
  )
}
