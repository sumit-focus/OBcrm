'use client';

import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowDownAZ,
  ArrowUpAZ,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
} from 'lucide-react';
import { EmptyState } from '@/components/app/shared';
import { cn } from '@/lib/utils';

export type Column<T> = {
  id: string;
  header: ReactNode;
  accessor?: keyof T;
  cell?: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  exportValue?: (row: T) => string | number;
  sortable?: boolean;
  className?: string;
  headerClassName?: string;
};

type SearchKey<T> = keyof T | ((row: T) => unknown);

type DataTableProps<T extends Record<string, any>> = {
  title?: ReactNode;
  description?: ReactNode;
  columns: Column<T>[];
  data: T[];
  rowKey: keyof T | ((row: T) => string);
  pageSize?: number;
  searchPlaceholder?: string;
  searchKeys?: SearchKey<T>[];
  toolbar?: ReactNode;
  actions?: ReactNode;
  exportFileName?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
};

function normalizeValue(value: unknown) {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'number') {
    return value;
  }

  return String(value).toLowerCase();
}

function readSearchValue<T>(row: T, key: SearchKey<T>) {
  if (typeof key === 'function') {
    return key(row);
  }

  return row[key];
}

function escapeCsvValue(value: string | number) {
  const normalizedValue = String(value ?? '');
  if (!/[",\n]/.test(normalizedValue)) {
    return normalizedValue;
  }

  return `"${normalizedValue.replace(/"/g, '""')}"`;
}

export default function DataTable<T extends Record<string, any>>({
  title,
  description,
  columns,
  data,
  rowKey,
  pageSize = 10,
  searchPlaceholder = 'Search records',
  searchKeys = [],
  toolbar,
  actions,
  exportFileName = 'workspace-table',
  emptyTitle = 'No records found',
  emptyDescription = 'Adjust filters or add new records to populate this table.',
  className = '',
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [sortState, setSortState] = useState<{
    columnId: string;
    direction: 'asc' | 'desc';
  } | null>(null);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();

    return data.filter((row) => {
      if (!query || searchKeys.length === 0) {
        return true;
      }

      return searchKeys.some((key) =>
        String(readSearchValue(row, key) ?? '')
          .toLowerCase()
          .includes(query)
      );
    });
  }, [data, search, searchKeys]);

  const sortedRows = useMemo(() => {
    if (!sortState) {
      return filteredRows;
    }

    const column = columns.find((item) => item.id === sortState.columnId);
    if (!column) {
      return filteredRows;
    }

    return [...filteredRows].sort((left, right) => {
      const leftValue = normalizeValue(
        column.sortValue
          ? column.sortValue(left)
          : column.accessor
            ? left[column.accessor]
            : ''
      );
      const rightValue = normalizeValue(
        column.sortValue
          ? column.sortValue(right)
          : column.accessor
            ? right[column.accessor]
            : ''
      );

      if (leftValue < rightValue) {
        return sortState.direction === 'asc' ? -1 : 1;
      }

      if (leftValue > rightValue) {
        return sortState.direction === 'asc' ? 1 : -1;
      }

      return 0;
    });
  }, [columns, filteredRows, sortState]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const exportRows = () => {
    const headerRow = columns.map((column) => escapeCsvValue(String(column.header)));
    const bodyRows = sortedRows.map((row) =>
      columns
        .map((column) =>
          escapeCsvValue(
            column.exportValue
              ? column.exportValue(row)
              : column.accessor
                ? String(row[column.accessor] ?? '')
                : ''
          )
        )
        .join(',')
    );

    const csvContent = [headerRow.join(','), ...bodyRows].join('\n');
    const csvBlob = new Blob([csvContent], {
      type: 'text/csv;charset=utf-8;',
    });
    const downloadUrl = URL.createObjectURL(csvBlob);
    const anchor = document.createElement('a');
    anchor.href = downloadUrl;
    anchor.download = `${exportFileName}.csv`;
    anchor.click();
    URL.revokeObjectURL(downloadUrl);
  };

  const toggleSort = (columnId: string) => {
    setPage(1);
    setSortState((current) => {
      if (!current || current.columnId !== columnId) {
        return { columnId, direction: 'asc' };
      }

      if (current.direction === 'asc') {
        return { columnId, direction: 'desc' };
      }

      return null;
    });
  };

  const resolveRowKey = (row: T) =>
    typeof rowKey === 'function' ? rowKey(row) : String(row[rowKey]);

  return (
    <section className={cn('rounded-[1.75rem] border border-slate-200/90 bg-white/96 p-6 shadow-[var(--ds-shadow-soft)]', className)}>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          {title ? <h2 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">{title}</h2> : null}
          {description ? <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {actions}
          <button
            type="button"
            onClick={exportRows}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
        <label className="flex items-center gap-3 rounded-[1.2rem] border border-slate-200 bg-slate-50/90 px-4 py-3 shadow-sm">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
            placeholder={searchPlaceholder}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
        {toolbar ? <div className="flex flex-wrap gap-2">{toolbar}</div> : null}
      </div>

      {sortedRows.length === 0 ? (
        <div className="mt-6">
          <EmptyState title={emptyTitle} description={emptyDescription} />
        </div>
      ) : (
        <>
          <div className="mt-6 overflow-hidden rounded-[1.45rem] border border-slate-200">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1024px] text-left">
                <thead className="bg-slate-50/95">
                  <tr>
                    {columns.map((column) => {
                      const isSorted = sortState?.columnId === column.id;
                      const isSortable = column.sortable !== false;

                      return (
                        <th
                          key={column.id}
                          className={cn(
                            'px-4 py-4 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-slate-500',
                            column.headerClassName
                          )}
                        >
                          {isSortable ? (
                            <button
                              type="button"
                              onClick={() => toggleSort(column.id)}
                              className="inline-flex items-center gap-2 transition hover:text-slate-900"
                            >
                              <span>{column.header}</span>
                              {isSorted ? (
                                sortState?.direction === 'asc' ? (
                                  <ArrowDownAZ className="h-3.5 w-3.5" />
                                ) : (
                                  <ArrowUpAZ className="h-3.5 w-3.5" />
                                )
                              ) : (
                                <ArrowDownAZ className="h-3.5 w-3.5 opacity-30" />
                              )}
                            </button>
                          ) : (
                            column.header
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {paginatedRows.map((row) => (
                    <tr key={resolveRowKey(row)} className="border-t border-slate-100 align-top transition hover:bg-slate-50/60">
                      {columns.map((column) => (
                        <td key={column.id} className={cn('px-4 py-4 text-sm text-slate-600', column.className)}>
                          {column.cell
                            ? column.cell(row)
                            : column.accessor
                              ? String(row[column.accessor] ?? '')
                              : ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-4 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">
              Showing <span className="font-semibold text-slate-900">{(safePage - 1) * pageSize + 1}</span> to{' '}
              <span className="font-semibold text-slate-900">
                {Math.min(safePage * pageSize, sortedRows.length)}
              </span>{' '}
              of <span className="font-semibold text-slate-900">{sortedRows.length}</span> records
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(current - 1, 1))}
                disabled={safePage <= 1}
                className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-700">
                Page {safePage} / {totalPages}
              </div>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(current + 1, totalPages))}
                disabled={safePage >= totalPages}
                className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
