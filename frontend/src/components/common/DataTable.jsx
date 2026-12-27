import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  LayoutGridIcon,
  LayoutListIcon,
  PrinterIcon,
  SearchIcon,
  SlidersHorizontalIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const PAGE_SIZE_OPTIONS = [5, 10, 20, 30, 40, 50];

function getPrintableColumns(table) {
  return table
    .getAllLeafColumns()
    .filter((column) => column.getIsVisible() && !isActionColumn(column));
}

function getPrintCellValue(column, row) {
  const rowData = row.original;
  if (column.columnDef.meta?.printValue) {
    return column.columnDef.meta.printValue(rowData);
  }

  const accessorKey = column.columnDef.accessorKey;
  if (accessorKey) {
    const value = accessorKey
      .split(".")
      .reduce((acc, key) => (acc == null ? acc : acc[key]), rowData);
    if (value != null && value !== "") return String(value);
  }

  return "—";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function printDataTable({ title, printedOn, columns, rows }) {
  const headerCells = columns
    .map((column) => `<th>${escapeHtml(getColumnHeaderLabel(column))}</th>`)
    .join("");
  const bodyRows = rows
    .map((row) => {
      const cells = columns
        .map((column) => `<td>${escapeHtml(getPrintCellValue(column, row))}</td>`)
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html>
  <head>
    <title>${escapeHtml(title)}</title>
    <style>
      body { font-family: Arial, sans-serif; margin: 24px; color: #111; }
      h1 { font-size: 20px; margin: 0 0 8px; }
      p { margin: 0 0 16px; color: #555; font-size: 12px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th, td { border: 1px solid #ddd; padding: 8px 10px; text-align: left; vertical-align: top; }
      th { background: #f5f5f5; }
      tr:nth-child(even) td { background: #fafafa; }
      @media print {
        body { margin: 0; }
      }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(printedOn)}</p>
    <table>
      <thead><tr>${headerCells}</tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>
  </body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const printFrame = iframe.contentWindow;
  if (!printFrame) {
    document.body.removeChild(iframe);
    return;
  }

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  printFrame.document.open();
  printFrame.document.write(html);
  printFrame.document.close();

  const triggerPrint = () => {
    printFrame.focus();
    printFrame.print();
    window.setTimeout(cleanup, 1000);
  };

  if (printFrame.document.readyState === "complete") {
    triggerPrint();
  } else {
    iframe.onload = triggerPrint;
  }
}

function getColumnHeaderLabel(column) {
  const header = column.columnDef.header;
  if (typeof header === "string") return header;
  if (column.columnDef.meta?.label) return column.columnDef.meta.label;
  return column.id.replace(/_/g, " ");
}

function isActionColumn(column) {
  return (
    column.id === "actions" || column.columnDef.meta?.gridRole === "actions"
  );
}

function isGridHiddenColumn(column) {
  return column.columnDef.meta?.gridHidden === true;
}

function DataTableGridView({ table }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {table.getRowModel().rows.map((row) => {
        const visibleCells = row
          .getVisibleCells()
          .filter(
            (cell) =>
              !isActionColumn(cell.column) && !isGridHiddenColumn(cell.column)
          );
        const actionCell = row
          .getVisibleCells()
          .find((cell) => isActionColumn(cell.column));
        const primaryCell =
          visibleCells.find(
            (cell) => cell.column.columnDef.meta?.gridPrimary === true
          ) ?? visibleCells[0];
        const detailCells = visibleCells.filter(
          (cell) => cell.id !== primaryCell?.id
        );

        return (
          <Card
            key={row.id}
            size="sm"
            className="transition-all hover:ring-foreground/20"
          >
            {(primaryCell || actionCell) && (
              <CardHeader className="pb-2">
                {primaryCell ? (
                  <CardTitle className="min-w-0 truncate text-sm">
                    {flexRender(
                      primaryCell.column.columnDef.cell,
                      primaryCell.getContext()
                    )}
                  </CardTitle>
                ) : null}
                {actionCell ? (
                  <CardAction className="self-center">
                    {flexRender(
                      actionCell.column.columnDef.cell,
                      actionCell.getContext()
                    )}
                  </CardAction>
                ) : null}
              </CardHeader>
            )}
            {detailCells.length > 0 ? (
              <CardContent className="grid grid-cols-2 gap-x-4 gap-y-3">
                {detailCells.map((cell) => {
                  const isFullWidth = cell.column.columnDef.meta?.gridFull;
                  return (
                    <div
                      key={cell.id}
                      className={cn(
                        "flex flex-col gap-0.5",
                        isFullWidth && "col-span-2"
                      )}
                    >
                      <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                        {getColumnHeaderLabel(cell.column)}
                      </span>
                      <div className="text-xs wrap-break-word">
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}

/**
 * Reusable, schema-driven data table built on TanStack Table + shadcn UI.
 *
 * @param {Array} columns TanStack column definitions.
 * @param {Array} data Row data.
 * @param {boolean} loading Whether the data is loading.
 * @param {boolean} searchable Whether to show the global search input.
 * @param {string} searchPlaceholder Placeholder for the search input.
 * @param {React.ReactNode} toolbar Extra content rendered on the right of the toolbar.
 * @param {string} emptyMessage Message displayed when there are no rows.
 * @param {number} pageSize Initial page size.
 * @param {boolean} enableViewToggle Whether to show the table/grid view toggle.
 * @param {boolean} enablePrint Whether to show the print button.
 * @param {string} printTitle Title used in the print view.
 * @param {React.ReactNode} footer Replaces the paging, when the API pages the rows.
 */
export function DataTable({
  columns,
  data = [],
  loading = false,
  searchable = true,
  searchPlaceholder,
  toolbar = null,
  emptyMessage,
  pageSize = 10,
  enableColumnSelection = true,
  enableViewToggle = true,
  enablePrint = true,
  printTitle = "",
  defaultView = "table",
  footer = null,
}) {
  const { t } = useTranslation();
  const [sorting, setSorting] = React.useState([]);
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [columnVisibility, setColumnVisibility] = React.useState({});
  const [viewMode, setViewMode] = React.useState(defaultView);
  const [pagination, setPagination] = React.useState({
    pageIndex: 0,
    pageSize,
  });

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter, columnVisibility, pagination },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const handlePrint = () => {
    const printableColumns = getPrintableColumns(table);
    const rows = table.getFilteredRowModel().rows;
    if (!printableColumns.length || !rows.length) return;

    printDataTable({
      title: printTitle,
      printedOn: t("table.printedOn", { date: formatDateTime(new Date()) }),
      columns: printableColumns,
      rows,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {(searchable || toolbar || enableViewToggle || enableColumnSelection || enablePrint) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {searchable ? (
            <div className="relative w-full sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={globalFilter ?? ""}
                onChange={(event) => setGlobalFilter(event.target.value)}
                placeholder={searchPlaceholder ?? t("common.search")}
                className="h-9 pl-8"
              />
            </div>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center gap-2">
            {enableViewToggle ? (
              <ToggleGroup
                multiple={false}
                value={viewMode ? [viewMode] : []}
                onValueChange={(value) => {
                  setViewMode(value[0] ?? "table");
                }}
                variant="outline"
                size="sm"
                spacing={0}
              >
                <ToggleGroupItem value="table" aria-label={t("table.tableView")}>
                  <LayoutListIcon />
                </ToggleGroupItem>
                <ToggleGroupItem value="grid" aria-label={t("table.gridView")}>
                  <LayoutGridIcon />
                </ToggleGroupItem>
              </ToggleGroup>
            ) : null}
            {enableColumnSelection ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant="outline" size="sm">
                      <SlidersHorizontalIcon />
                      {t("table.columns")}
                    </Button>
                  }
                />
                <DropdownMenuContent align="end" className="w-44">
                  {table
                    .getAllLeafColumns()
                    .filter((column) => column.getCanHide())
                    .map((column) => (
                      <DropdownMenuCheckboxItem
                        key={column.id}
                        checked={column.getIsVisible()}
                        onCheckedChange={(value) =>
                          column.toggleVisibility(Boolean(value))
                        }
                      >
                        {typeof column.columnDef.header === "string"
                          ? column.columnDef.header
                          : column.id}
                      </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            {enablePrint ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrint}
                disabled={loading || table.getFilteredRowModel().rows.length === 0}
              >
                <PrinterIcon />
                {t("table.print")}
              </Button>
            ) : null}
            {toolbar}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex h-32 items-center justify-center rounded-xl border bg-card">
          <Spinner />
        </div>
      ) : viewMode === "grid" ? (
        table.getRowModel().rows.length ? (
          <DataTableGridView table={table} />
        ) : (
          <div className="flex h-32 items-center justify-center rounded-xl border bg-card text-muted-foreground">
            {emptyMessage ?? t("table.empty")}
          </div>
        )
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id} className="h-11">
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length ? (
                table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-32 text-center text-muted-foreground"
                  >
                    {emptyMessage ?? t("table.empty")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {footer}
      {!footer && !loading && table.getFilteredRowModel().rows.length > 0 && (
        <div className="flex items-center justify-between">
          <div className="hidden flex-1 text-sm text-muted-foreground lg:flex">
            {t("table.total", { count: table.getFilteredRowModel().rows.length })}
          </div>
          <div className="flex w-full items-center gap-8 lg:w-fit">
            <div className="hidden items-center gap-2 lg:flex">
              <Label htmlFor="rows-per-page" className="text-sm font-medium">
                {t("table.rowsPerPage")}
              </Label>
              <Select
                value={`${table.getState().pagination.pageSize}`}
                onValueChange={(value) => {
                  table.setPageSize(Number(value));
                }}
                items={PAGE_SIZE_OPTIONS.map((size) => ({
                  label: `${size}`,
                  value: `${size}`,
                }))}
              >
                <SelectTrigger size="sm" className="w-20" id="rows-per-page">
                  <SelectValue
                    placeholder={table.getState().pagination.pageSize}
                  />
                </SelectTrigger>
                <SelectContent side="top">
                  <SelectGroup>
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <SelectItem key={size} value={`${size}`}>
                        {size}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex w-fit items-center justify-center text-sm font-medium">
              {t("table.pageOf", {
                page: table.getState().pagination.pageIndex + 1,
                pages: table.getPageCount(),
              })}
            </div>
            <div className="ml-auto flex items-center gap-2 lg:ml-0">
              <Button
                variant="outline"
                className="hidden size-8 lg:flex"
                size="icon"
                onClick={() => table.setPageIndex(0)}
                disabled={!table.getCanPreviousPage()}
              >
                <span className="sr-only">{t("table.first")}</span>
                <ChevronsLeftIcon />
              </Button>
              <Button
                variant="outline"
                className="size-8"
                size="icon"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                <span className="sr-only">{t("table.previous")}</span>
                <ChevronLeftIcon />
              </Button>
              <Button
                variant="outline"
                className="size-8"
                size="icon"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                <span className="sr-only">{t("table.next")}</span>
                <ChevronRightIcon />
              </Button>
              <Button
                variant="outline"
                className="hidden size-8 lg:flex"
                size="icon"
                onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                disabled={!table.getCanNextPage()}
              >
                <span className="sr-only">{t("table.last")}</span>
                <ChevronsRightIcon />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
