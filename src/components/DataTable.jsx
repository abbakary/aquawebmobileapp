import React, { useMemo, useState, useEffect } from 'react'
import { flexRender } from '@tanstack/react-table'
import {
  useLegacyTable as useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
} from '@tanstack/react-table/legacy'
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Eye,
  RotateCcw,
  Check,
  Minus,
  Fish,
} from 'lucide-react'
import { getInitialLang } from '../i18n'

const dtT = (sw, en) => (getInitialLang() === 'sw' ? sw : en)

export function TableCode({ children, onClick, className = '' }) {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={e => {
          e.stopPropagation()
          onClick(e)
        }}
        className={`text-[#2563eb] hover:text-blue-800 hover:underline font-semibold font-mono text-[12.5px] text-left bg-transparent border-0 p-0 cursor-pointer tabular-nums ${className}`}
      >
        {children}
      </button>
    )
  }
  return (
    <span className={`text-[#2563eb] font-semibold font-mono text-[12.5px] tabular-nums ${className}`}>
      {children}
    </span>
  )
}

export function TableStack({ title, sub, mono = false, className = '' }) {
  return (
    <div className={`flex flex-col leading-snug min-w-0 ${className}`}>
      <span className={`text-[12.5px] font-medium text-slate-900 break-words ${mono ? 'font-mono tabular-nums' : ''}`}>
        {title ?? '—'}
      </span>
      {sub != null && sub !== '' && (
        <span className="text-[11px] text-slate-400 break-words mt-0.5">
          {sub}
        </span>
      )}
    </div>
  )
}

export function TableViewBtn({ onClick, label }) {
  return (
    <button
      type="button"
      onClick={e => {
        e.stopPropagation()
        onClick?.(e)
      }}
      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-700 text-[11.5px] font-medium shadow-2xs transition cursor-pointer whitespace-nowrap"
    >
      <Eye size={12} className="text-slate-600 shrink-0" />
      <span>{label || dtT('Angalia', 'View')}</span>
    </button>
  )
}

function CircularCheckbox({ checked, indeterminate, onChange, ariaLabel }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-label={ariaLabel}
      onClick={e => {
        e.stopPropagation()
        onChange?.()
      }}
      className={`w-[18px] h-[18px] rounded-full border-[1.5px] inline-flex items-center justify-center transition shrink-0 cursor-pointer ${
        checked || indeterminate
          ? 'bg-[#2563eb] border-[#2563eb] text-white shadow-xs'
          : 'bg-white border-slate-300 hover:border-blue-400'
      }`}
    >
      {indeterminate ? (
        <Minus size={11} strokeWidth={3} />
      ) : checked ? (
        <Check size={11} strokeWidth={3} />
      ) : null}
    </button>
  )
}

function flattenText(rowObj) {
  if (!rowObj || typeof rowObj !== 'object') return String(rowObj ?? '')
  const parts = []
  for (const val of Object.values(rowObj)) {
    if (val == null) continue
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      parts.push(String(val))
    } else if (Array.isArray(val)) {
      parts.push(val.map(v => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join(' '))
    }
  }
  return parts.join(' ').toLowerCase()
}

export default function DataTable({
  data = [],
  columns = [],
  showFilters = true,
  filterTitle,
  filterSubtitle,
  searchPlaceholder,
  searchAccessor,
  filters = [],
  dateAccessor,
  dateLabel,
  toggle,
  enableSelection = true,
  initialSorting = [],
  pageSize: initialPageSize = 10,
  compact = false,
  onRowClick,
  emptyText,
  footer = null,
  getRowId,
  onSelectionChange,
  toolbarRight = null,
  className = '',
}) {
  const [sorting, setSorting] = useState(initialSorting)
  const [globalFilter, setGlobalFilter] = useState('')
  const [filterValues, setFilterValues] = useState({})
  const [dateRange, setDateRange] = useState('all')
  const [toggleOn, setToggleOn] = useState(Boolean(toggle?.defaultChecked))
  const [rowSelection, setRowSelection] = useState({})
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: initialPageSize,
  })

  // Keep pageSize synced if prop changes
  useEffect(() => {
    setPagination(prev => ({ ...prev, pageSize: initialPageSize, pageIndex: 0 }))
  }, [initialPageSize])

  // Apply facet dropdowns, date filter, and optional toggle before TanStack sorting/search/pagination
  const preFilteredData = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10)
    const nowMs = Date.now()

    return (data || []).filter(row => {
      for (const fDef of filters) {
        const selected = filterValues[fDef.key]
        if (!selected || selected === 'all') continue
        const rowVal = fDef.accessor ? fDef.accessor(row) : row?.[fDef.key]
        if (String(rowVal ?? '') !== String(selected)) return false
      }

      if (dateAccessor && dateRange !== 'all') {
        const rawDate = String(dateAccessor(row) || '').slice(0, 10)
        if (!rawDate) return false
        if (dateRange === 'today' && rawDate !== todayStr) return false
        if (dateRange === '7d') {
          const ts = new Date(rawDate).getTime()
          if (!Number.isFinite(ts) || nowMs - ts > 7 * 86400000) return false
        }
        if (dateRange === '30d') {
          const ts = new Date(rawDate).getTime()
          if (!Number.isFinite(ts) || nowMs - ts > 30 * 86400000) return false
        }
      }

      if (toggle?.predicate && toggleOn) {
        if (!toggle.predicate(row)) return false
      }

      return true
    })
  }, [data, filters, filterValues, dateAccessor, dateRange, toggle, toggleOn])

  // Prepend circular selection column when enabled
  const tableColumns = useMemo(() => {
    const baseCols = (columns || []).map(col => ({
      ...col,
      enableSorting: col.enableSorting !== false && col.id !== 'actions',
    }))

    if (!enableSelection) return baseCols

    const selectCol = {
      id: '__select__',
      enableSorting: false,
      enableGlobalFilter: false,
      meta: { isSelect: true, thClassName: 'w-7 px-1 text-center', tdClassName: 'w-7 px-1 text-center' },
      header: ({ table }) => (
        <div className="flex items-center justify-center">
          <CircularCheckbox
            checked={table.getIsAllPageRowsSelected()}
            indeterminate={table.getIsSomePageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
            ariaLabel={dtT('Chagua mistari yote', 'Select all rows')}
          />
        </div>
      ),
      cell: ({ row }) => (
        <div className="flex items-center justify-center">
          <CircularCheckbox
            checked={row.getIsSelected()}
            indeterminate={row.getIsSomeSelected()}
            onChange={row.getToggleSelectedHandler()}
            ariaLabel={dtT('Chagua mstari', 'Select row')}
          />
        </div>
      ),
    }

    return [selectCol, ...baseCols]
  }, [columns, enableSelection])

  const table = useReactTable({
    data: preFilteredData,
    columns: tableColumns,
    state: {
      sorting,
      globalFilter,
      rowSelection,
      pagination,
    },
    getRowId: getRowId || ((row, idx) => String(row?.id ?? row?.no ?? row?.code ?? idx)),
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onRowSelectionChange: next => {
      setRowSelection(prev => {
        const resolved = typeof next === 'function' ? next(prev) : next
        if (onSelectionChange) {
          onSelectionChange(Object.keys(resolved).filter(k => resolved[k]))
        }
        return resolved
      })
    },
    onPaginationChange: setPagination,
    globalFilterFn: (row, _columnId, filterValue) => {
      const q = String(filterValue || '').trim().toLowerCase()
      if (!q) return true
      if (searchAccessor) {
        return String(searchAccessor(row.original) || '').toLowerCase().includes(q)
      }
      return flattenText(row.original).includes(q)
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })

  const filteredCount = table.getFilteredRowModel().rows.length
  const pageCount = table.getPageCount()
  const { pageIndex, pageSize } = table.getState().pagination
  const selectedCount = Object.values(rowSelection).filter(Boolean).length

  const hasActiveFilter =
    Boolean(globalFilter) ||
    dateRange !== 'all' ||
    toggleOn ||
    Object.values(filterValues).some(v => v && v !== 'all')

  const resetAllFilters = () => {
    setGlobalFilter('')
    setFilterValues({})
    setDateRange('all')
    setToggleOn(false)
    if (toggle?.onChange) toggle.onChange(false)
    table.setPageIndex(0)
  }

  const startRow = filteredCount === 0 ? 0 : pageIndex * pageSize + 1
  const endRow = Math.min(filteredCount, (pageIndex + 1) * pageSize)

  return (
    <div className={`flex flex-col gap-3 min-w-0 max-w-full ${className}`}>
      {/* Top Filters Card matching reference UI */}
      {showFilters && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="text-[14px] font-bold text-slate-900 m-0 leading-tight">
                {filterTitle || dtT('Vichujio', 'Filters')}
              </h4>
              <p className="text-xs text-slate-500 m-0 mt-0.5 leading-snug">
                {filterSubtitle || dtT('Tafuta na uchuje kumbukumbu za jedwali', 'Search and filter records')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {selectedCount > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold">
                  {selectedCount} {dtT('zimechaguliwa', 'selected')}
                  <button
                    type="button"
                    onClick={() => setRowSelection({})}
                    className="text-blue-600 hover:text-blue-900 underline ml-1 cursor-pointer bg-transparent border-0 p-0 text-[11px]"
                  >
                    {dtT('Ondoa', 'Clear')}
                  </button>
                </span>
              )}
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-medium cursor-pointer"
                >
                  <RotateCcw size={12} />
                  {dtT('Weka upya', 'Reset')}
                </button>
              )}
              {toolbarRight}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 mt-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[180px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={globalFilter}
                onChange={e => {
                  setGlobalFilter(e.target.value)
                  table.setPageIndex(0)
                }}
                placeholder={searchPlaceholder || dtT('Tafuta kwa namba, jina au maelezo...', 'Search by code, name or reference...')}
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-[13px] text-slate-800 bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition"
              />
            </div>

            {/* Dynamic Dropdown Filters */}
            {filters.map(fDef => {
              const rawOpts =
                fDef.options && fDef.options.length > 0
                  ? fDef.options
                  : Array.from(
                      new Set(
                        (data || [])
                          .map(row => (fDef.accessor ? fDef.accessor(row) : row?.[fDef.key]))
                          .filter(v => v != null && String(v).trim() !== '')
                          .map(v => String(v))
                      )
                    ).sort((a, b) => a.localeCompare(b))
              const opts = rawOpts.map(o =>
                typeof o === 'string' ? { value: o, label: o } : o
              )
              return (
                <div key={fDef.key} className="relative shrink-0">
                  <select
                    value={filterValues[fDef.key] || 'all'}
                    onChange={e => {
                      setFilterValues(prev => ({ ...prev, [fDef.key]: e.target.value }))
                      table.setPageIndex(0)
                    }}
                    aria-label={fDef.label}
                    className="appearance-none bg-white border border-slate-200 rounded-lg pl-3 pr-8 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-blue-500 outline-none cursor-pointer"
                  >
                    <option value="all">{fDef.allLabel || fDef.label}</option>
                    {opts.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
              )
            })}

            {/* Optional Date Filter */}
            {dateAccessor && (
              <div className="relative shrink-0">
                <Calendar size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                <select
                  value={dateRange}
                  onChange={e => {
                    setDateRange(e.target.value)
                    table.setPageIndex(0)
                  }}
                  aria-label={dateLabel || dtT('Tarehe', 'Date')}
                  className="appearance-none bg-white border border-slate-200 rounded-lg pl-8 pr-8 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-blue-500 outline-none cursor-pointer"
                >
                  <option value="all">{dateLabel || dtT('Tarehe Zote', 'Submitted date')}</option>
                  <option value="today">{dtT('Leo', 'Today')}</option>
                  <option value="7d">{dtT('Siku 7 zilizopita', 'Last 7 days')}</option>
                  <option value="30d">{dtT('Siku 30 zilizopita', 'Last 30 days')}</option>
                </select>
                <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            )}

            {/* Optional Pill Toggle Switch */}
            {toggle && (
              <label className="inline-flex items-center gap-2 cursor-pointer select-none pl-1 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={toggleOn}
                  onClick={() => {
                    const next = !toggleOn
                    setToggleOn(next)
                    toggle.onChange?.(next)
                    table.setPageIndex(0)
                  }}
                  className={`relative w-9 h-5 rounded-full transition-colors border-0 cursor-pointer p-0.5 ${
                    toggleOn ? 'bg-[#2563eb]' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                      toggleOn ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
                <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
                  {toggle.label}
                </span>
              </label>
            )}
          </div>
        </div>
      )}

      {/* Main TanStack Table Card */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs min-w-0 max-w-full">
        <div className="w-full max-w-full overflow-x-hidden">
          <table className="w-full max-w-full border-collapse text-left text-[12.5px] table-auto">
            <thead>
              {table.getHeaderGroups().map(headerGroup => (
                <tr key={headerGroup.id} className="bg-slate-50/80 border-b border-slate-200">
                  {headerGroup.headers.map(header => {
                    const meta = header.column.columnDef.meta || {}
                    const canSort = header.column.getCanSort()
                    const sorted = header.column.getIsSorted()
                    const alignClass =
                      meta.align === 'right'
                        ? 'text-right justify-end'
                        : meta.align === 'center'
                          ? 'text-center justify-center'
                          : 'text-left justify-start'

                    return (
                      <th
                        key={header.id}
                        className={`px-1.5 py-2 text-[10px] font-semibold uppercase tracking-normal text-slate-500 whitespace-normal leading-tight select-none ${
                          meta.align === 'right' ? 'text-right' : meta.align === 'center' ? 'text-center' : 'text-left'
                        } ${meta.thClassName || ''}`}
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className={`inline-flex items-center gap-0.5 bg-transparent border-0 p-0 font-semibold uppercase tracking-normal text-[10px] leading-tight cursor-pointer transition ${
                              sorted ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                            } ${alignClass} w-full`}
                          >
                            <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
                            {sorted === 'asc' ? (
                              <ArrowUp size={11} className="text-[#2563eb] shrink-0" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown size={11} className="text-[#2563eb] shrink-0" />
                            ) : (
                              <ArrowUpDown size={11} className="text-slate-400/80 shrink-0" />
                            )}
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>

            <tbody className="divide-y divide-slate-100">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={tableColumns.length} className="px-4 py-10 text-center">
                    <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400">
                      <Fish size={24} className="text-slate-300" />
                      <span className="text-xs font-medium text-slate-500">
                        {emptyText || dtT('Hakuna data zinazolingana na vichujio vyako.', 'No records match your filters.')}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map(row => {
                  const isSel = row.getIsSelected()
                  return (
                    <tr
                      key={row.id}
                      onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                      className={`transition-colors ${
                        isSel ? 'bg-blue-50/45' : 'hover:bg-slate-50/85'
                      } ${onRowClick ? 'cursor-pointer' : ''}`}
                    >
                      {row.getVisibleCells().map(cell => {
                        const meta = cell.column.columnDef.meta || {}
                        return (
                          <td
                            key={cell.id}
                            className={`px-1.5 ${compact ? 'py-1.5' : 'py-2'} text-[12px] text-slate-700 align-middle break-words ${
                              meta.align === 'right' ? 'text-right' : meta.align === 'center' ? 'text-center' : 'text-left'
                            } ${meta.nowrap ? 'xl:whitespace-nowrap' : ''} ${meta.tdClassName || ''}`}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })
              )}
            </tbody>

            {footer && <tfoot className="bg-slate-50/90 border-t border-slate-200">{footer}</tfoot>}
          </table>
        </div>

        {/* Clean Pagination & Count Footer */}
        {(!compact || pageCount > 1 || filteredCount > 0) && (
          <div className="px-3.5 py-2.5 bg-slate-50/60 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-3">
              <span className="tabular-nums">
                {dtT('Inaonyesha', 'Showing')} <b className="text-slate-800">{startRow}–{endRow}</b> {dtT('kati ya', 'of')}{' '}
                <b className="text-slate-800">{filteredCount}</b>
              </span>
              {enableSelection && !showFilters && selectedCount > 0 && (
                <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 font-semibold">
                  {selectedCount} {dtT('zimechaguliwa', 'selected')}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!compact && (
                <select
                  value={pageSize}
                  onChange={e => table.setPageSize(Number(e.target.value))}
                  aria-label={dtT('Idadi kwa ukurasa', 'Rows per page')}
                  className="bg-white border border-slate-200 rounded-md px-2 py-1 text-xs font-medium text-slate-700 outline-none cursor-pointer"
                >
                  {[10, 25, 50, 100].map(sz => (
                    <option key={sz} value={sz}>
                      {sz} / {dtT('ukurasa', 'page')}
                    </option>
                  ))}
                </select>
              )}

              {pageCount > 1 && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => table.previousPage()}
                    disabled={!table.getCanPreviousPage()}
                    aria-label={dtT('Ukurasa uliopita', 'Previous page')}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="px-2 font-mono text-[11.5px] font-semibold text-slate-700 tabular-nums">
                    {pageIndex + 1} / {pageCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => table.nextPage()}
                    disabled={!table.getCanNextPage()}
                    aria-label={dtT('Ukurasa ujao', 'Next page')}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
