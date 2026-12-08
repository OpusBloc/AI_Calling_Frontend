"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Phone } from "lucide-react";

import { usePlivoNumbers, usePlivoPools } from "@/hooks/hooks";
import {
  EmptyState,
  ErrorState,
  LinkRow,
  SearchInput,
  SectionHeader,
  StatusBadge,
  Table,
  TableMessage,
  TablePagination,
  usePagination,
} from "@/components/ui";
import { TableSkeleton, useSkeletonVisibility } from "@/components/skeletons";
import { POOL_COLUMNS } from "@/components/skeletons/table-columns";

const HEAD = POOL_COLUMNS.map((column) => column.label);

export const deletePoolMessage = (name: string) =>
  `"${name}" will be deleted and its numbers freed for other pools. Campaigns using it will no longer call from these numbers.`;

export function PoolsTab() {
  const router = useRouter();
  const pools = usePlivoPools();
  const numbers = usePlivoNumbers();
  const [search, setSearch] = useState("");
  const showPoolSkeleton = useSkeletonVisibility(pools.isLoading);

  const all = pools.data ?? [];
  const term = search.trim().toLowerCase();
  const filtered = all.filter(
    (p) => !term || p.name.toLowerCase().includes(term) || p.phone_numbers.some((n) => n.includes(term)),
  );
  const pagination = usePagination(filtered, 10);
  const unassigned = (numbers.data ?? []).filter((n) => !n.plivo_pool_id).length;

  return (
    <section className="blue-fields">
      <SectionHeader
        title="Plivo pools"
        leading={(
          <button
            type="button"
            aria-label="Back to dashboard"
            title="Back to dashboard"
            onClick={() => router.push("/?tab=dashboard")}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
        )}
        description={
          numbers.data
            ? `${numbers.data.length} Plivo numbers synced · ${unassigned} not in any pool.`
            : "Groups of Plivo numbers that campaigns call from."
        }
      />

      {pools.isError ? (
        <ErrorState
          message={(pools.error as Error).message}
          onRetry={() => pools.refetch()}
          showRetryIcon={false}
        />
      ) : pools.isSuccess && all.length === 0 && !showPoolSkeleton ? (
        <EmptyState
          icon={<Phone size={20} />}
          title="No Plivo pools yet"
          text="No Plivo pools are available yet."
        />
      ) : (
        <div className="space-y-3">
          <SearchInput value={search} onChange={(value) => { setSearch(value); pagination.setPage(1); }} placeholder="Search pools or numbers" className="w-full sm:w-72" />
          <Table head={HEAD} columns={POOL_COLUMNS} label="Plivo pools" className="blue-table" loading={pools.isLoading || showPoolSkeleton} skeleton={<TableSkeleton columns={POOL_COLUMNS} />}>
            {filtered.length === 0 ? (
              <TableMessage cols={HEAD.length}>No pools match “{search}”.</TableMessage>
            ) : (
              pagination.pageItems.map((p) => (
                <LinkRow key={p.id} href={`/number-pool/pools/${encodeURIComponent(p.id)}`}>
                  <td className="px-4 py-3 font-medium text-heading">{p.name}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3">
                    <span className="tnum font-medium text-heading">{p.phone_numbers.length}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted">
                    {new Date(p.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" })}
                  </td>
                </LinkRow>
              ))
            )}
          </Table>
          <TablePagination
            total={pagination.total}
            page={pagination.page}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            bordered={false}
            className="mt-2"
          />
        </div>
      )}

    </section>
  );
}
