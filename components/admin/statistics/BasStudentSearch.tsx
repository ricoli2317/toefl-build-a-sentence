"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Loader2, Search, X } from "lucide-react";
import { TeacherCard, TeacherSectionTitle } from "@/components/teacher/TeacherUI";
import {
  fetchAdminStatistics,
  isAbortError,
  statisticsErrorText
} from "@/lib/adminStatistics/client.ts";
import { formatCount } from "@/lib/adminStatistics/format.ts";
import { unifiedStudentStatisticsHref } from "@/lib/adminStatistics/routes.ts";
import type {
  BasStatisticsNavigationRange,
  StudentStatisticsSource
} from "@/lib/adminStatistics/routes.ts";
import { appendUniqueStudents } from "@/lib/adminStatistics/students.ts";
import type {
  AdminStudentSearchItem,
  AdminStudentSearchResponse
} from "@/lib/adminStatistics/types.ts";
import {
  CompactSkeletonRows,
  EmptyPanel,
  PanelError
} from "./BasStatisticsUI";

const STUDENT_PAGE_SIZE = 8;

/**
 * Shared BAS / Reading Admin student search. The BAS page keeps its existing
 * name through the alias below; Reading imports the shared name.
 */
export function StatisticsStudentSearch({
  backHref,
  range,
  source
}: {
  backHref?: string;
  range?: BasStatisticsNavigationRange;
  source?: StudentStatisticsSource;
} = {}) {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<AdminStudentSearchItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const requestId = useRef(0);
  const loadMoreController = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), 350);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    const id = ++requestId.current;
    loadMoreController.current?.abort();
    loadMoreController.current = null;
    setLoadingMore(false);
    setLoadMoreError("");

    if (!search) {
      setItems([]);
      setTotal(0);
      setPage(1);
      setHasMore(false);
      setLoading(false);
      setError("");
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError("");

    const params = new URLSearchParams();
    params.set("search", search);
    params.set("page", "1");
    params.set("pageSize", String(STUDENT_PAGE_SIZE));

    fetchAdminStatistics<AdminStudentSearchResponse>(
      `/api/admin/statistics/students?${params.toString()}`,
      controller.signal
    )
      .then((payload) => {
        if (requestId.current !== id) return;
        setItems(payload.items);
        setTotal(payload.total);
        setPage(payload.page);
        setHasMore(payload.hasMore);
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(statisticsErrorText(loadError, "学生搜索失败，请稍后重试。"));
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [search, reloadToken]);

  async function loadMore() {
    if (loading || loadingMore || !hasMore) return;
    const id = ++requestId.current;
    loadMoreController.current?.abort();
    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoadingMore(true);
    setLoadMoreError("");

    const params = new URLSearchParams();
    params.set("search", search);
    params.set("page", String(page + 1));
    params.set("pageSize", String(STUDENT_PAGE_SIZE));

    try {
      const payload = await fetchAdminStatistics<AdminStudentSearchResponse>(
        `/api/admin/statistics/students?${params.toString()}`,
        controller.signal
      );
      if (requestId.current !== id) return;
      setItems((current) => appendUniqueStudents(current, payload.items));
      setTotal(payload.total);
      setPage(payload.page);
      setHasMore(payload.hasMore);
    } catch (loadError) {
      if (requestId.current !== id || isAbortError(loadError)) return;
      setLoadMoreError(statisticsErrorText(loadError, "加载更多学生失败，请稍后重试。"));
    } finally {
      if (requestId.current === id) setLoadingMore(false);
    }
  }

  function clearSearch() {
    setInput("");
    setSearch("");
  }

  return (
    <TeacherCard className="overflow-hidden p-0">
      <div className="border-b border-student-border px-4 py-4 sm:px-5">
        <TeacherSectionTitle>学生搜索</TeacherSectionTitle>
        <p className="mt-1 text-xs leading-5 text-student-muted">
          仅在有效统计范围内按姓名搜索。结果进入统一的 BAS / 阅读学生统计入口。
        </p>
      </div>

      <div className="p-4 sm:p-5">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-student-muted"
            size={18}
          />
          <input
            aria-label="按学生姓名搜索"
            className="teacher-input statistics-search-input w-full pl-10 pr-10"
            onChange={(event) => setInput(event.target.value)}
            placeholder="输入学生姓名"
            type="search"
            value={input}
          />
          {input ? (
            <button
              aria-label="清空学生搜索"
              className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-student-muted hover:bg-student-primary-soft hover:text-student-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
              onClick={clearSearch}
              type="button"
            >
              <X aria-hidden="true" size={16} />
            </button>
          ) : null}
        </div>

        <div className="mt-3">
          {!search ? (
            <EmptyPanel text="输入学生姓名开始搜索。" />
          ) : loading ? (
            <CompactSkeletonRows rows={3} />
          ) : error ? (
            <PanelError text={error} onRetry={() => setReloadToken((value) => value + 1)} />
          ) : items.length === 0 ? (
            <EmptyPanel text="未找到匹配的有效学生。请检查姓名后重试。" />
          ) : (
            <>
              <p className="mb-2 text-xs text-student-muted">
                共 {formatCount(total)} 名匹配 · 已显示 {formatCount(items.length)} / {formatCount(total)}
              </p>
              <ul className="grid list-none gap-2">
                {items.map((student) => (
                  <li key={student.studentId}>
                    <Link
                      className="group flex items-center gap-3 rounded-xl border border-student-border bg-white p-3 transition hover:border-student-primary-border hover:bg-student-primary-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
                      href={unifiedStudentStatisticsHref(student.studentId, {
                        back: backHref,
                        range,
                        source
                      })}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-student-primary-soft text-sm font-bold text-student-primary"
                      >
                        {student.displayName.slice(0, 1)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-student-text">
                          {student.displayName}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-student-muted">
                          {student.account ?? "未设置账号"}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-student-primary">
                        查看统计
                        <ArrowRight aria-hidden="true" size={14} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>

              {loadMoreError ? (
                <div className="mt-3">
                  <PanelError text={loadMoreError} onRetry={() => void loadMore()} />
                </div>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] leading-5 text-student-muted">
                  {hasMore ? "按姓名稳定排序，每次追加 8 名。" : "已显示全部匹配学生。"}
                </p>
                {hasMore ? (
                  <button
                    className="teacher-button-secondary min-h-9 px-3 py-1.5"
                    disabled={loadingMore}
                    onClick={() => void loadMore()}
                    type="button"
                  >
                    {loadingMore ? <Loader2 aria-hidden="true" className="animate-spin" size={15} /> : null}
                    {loadingMore ? "正在加载" : "加载更多（8 名）"}
                  </button>
                ) : null}
              </div>

              <p className="mt-3 text-[11px] leading-5 text-student-muted">
                学生统计页同时服务于 BAS 与阅读统计；进入后可返回当前来源页面。
              </p>
            </>
          )}
        </div>
      </div>
    </TeacherCard>
  );
}

/** Existing BAS import name; the implementation is shared. */
export const BasStudentSearch = StatisticsStudentSearch;
