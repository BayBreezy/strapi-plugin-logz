import {
  Box,
  Button,
  DatePicker,
  Flex,
  IconButton,
  Loader,
  SingleSelect,
  SingleSelectOption,
  Table,
  Tbody,
  Td,
  TextInput,
  Th,
  Thead,
  Tr,
  Typography,
} from "@strapi/design-system";
import { Eye, Search } from "@strapi/icons";
import { BackButton, Layouts, Page } from "@strapi/strapi/admin";
import { useEffect, useState } from "react";
import { useIntl } from "react-intl";
import LogDetailsModal from "../components/Logs/LogDetailsModal";
import StatusBadge from "../components/Logs/StatusBadge";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useTr } from "../hooks/useTr";
import { PLUGIN_ID } from "../pluginId";
import { useLogzApi } from "../services";
import type { LogEntry, Pagination } from "../types";
import { formatDuration, getRequester } from "../utils/format";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const STATUSES = ["2xx", "3xx", "4xx", "5xx"];
const PAGE_SIZES = [10, 25, 50, 100];
const SORTS = ["createdAt:desc", "createdAt:asc", "duration:desc", "duration:asc"] as const;

const LogsPage = () => {
  const translate = useTr();
  const { formatDate } = useIntl();
  const api = useLogzApi();

  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("");
  const [status, setStatus] = useState("");
  const [start, setStart] = useState<Date | undefined>();
  const [end, setEnd] = useState<Date | undefined>();
  const [sort, setSort] = useState<string>("createdAt:desc");
  const [pageSize, setPageSize] = useState(25);

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const debouncedSearch = useDebouncedValue(search);
  const hasFilters = !!(search || method || status || start || end);

  // The page is tied to the filters it was selected with, so changing a filter goes back
  // to the first page without an extra request for the old page.
  const filtersKey = JSON.stringify([
    debouncedSearch,
    method,
    status,
    start?.toISOString(),
    end?.toISOString(),
    sort,
    pageSize,
  ]);
  const [pageState, setPageState] = useState({ key: filtersKey, page: 1 });
  const page = pageState.key === filtersKey ? pageState.page : 1;
  const setPage = (next: number) => setPageState({ key: filtersKey, page: next });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    api
      .getLogs({ page, pageSize, search: debouncedSearch, method, status, start, end, sort })
      .then((result) => {
        if (!active) return;
        setLogs(result.data);
        setPagination(result.pagination);
      })
      .catch(() => active && setError(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // filtersKey covers every filter used in the request
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, filtersKey, page]);

  const resetFilters = () => {
    setSearch("");
    setMethod("");
    setStatus("");
    setStart(undefined);
    setEnd(undefined);
  };

  const pageCount = Math.max(pagination?.pageCount ?? 1, 1);

  return (
    <Page.Main>
      <Page.Title>{translate("logs.title")}</Page.Title>
      <Layouts.Header
        title={translate("logs.title")}
        subtitle={
          pagination ? translate("logs.subtitle", { total: pagination.total }) : translate("logs.loading")
        }
        navigationAction={<BackButton fallback={`/plugins/${PLUGIN_ID}`} />}
      />
      <Layouts.Content>
        <Flex direction="column" alignItems="stretch" gap={4}>
          <Flex gap={2} wrap="wrap" alignItems="flex-end">
            <Box style={{ flex: "3 1 320px" }}>
              <TextInput
                aria-label={translate("logs.search.label")}
                placeholder={translate("logs.search.placeholder")}
                startAction={<Search />}
                value={search}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
              />
            </Box>
            <Box style={{ flex: "1 1 150px" }}>
              <SingleSelect
                aria-label={translate("logs.filter.method")}
                placeholder={translate("logs.filter.allMethods")}
                value={method || undefined}
                onChange={(v: string | number) => setMethod(String(v))}
                onClear={() => setMethod("")}
                clearLabel={translate("logs.filter.clear")}
              >
                {METHODS.map((m) => (
                  <SingleSelectOption key={m} value={m}>
                    {m}
                  </SingleSelectOption>
                ))}
              </SingleSelect>
            </Box>
            <Box style={{ flex: "1 1 150px" }}>
              <SingleSelect
                aria-label={translate("logs.filter.status")}
                placeholder={translate("logs.filter.allStatuses")}
                value={status || undefined}
                onChange={(v: string | number) => setStatus(String(v))}
                onClear={() => setStatus("")}
                clearLabel={translate("logs.filter.clear")}
              >
                {STATUSES.map((s) => (
                  <SingleSelectOption key={s} value={s}>
                    {s}
                  </SingleSelectOption>
                ))}
              </SingleSelect>
            </Box>
            <Box style={{ flex: "1 1 160px" }}>
              <DatePicker
                aria-label={translate("startDate.label")}
                placeholder={translate("startDate.label")}
                value={start}
                onChange={(date?: Date) => setStart(date)}
                onClear={() => setStart(undefined)}
                clearLabel={translate("logs.filter.clear")}
              />
            </Box>
            <Box style={{ flex: "1 1 160px" }}>
              <DatePicker
                aria-label={translate("endDate.label")}
                placeholder={translate("endDate.label")}
                value={end}
                onChange={(date?: Date) => setEnd(date)}
                onClear={() => setEnd(undefined)}
                clearLabel={translate("logs.filter.clear")}
              />
            </Box>
            <Box style={{ flex: "1 1 170px" }}>
              <SingleSelect
                aria-label={translate("logs.sort.label")}
                value={sort}
                onChange={(v: string | number) => setSort(String(v))}
              >
                {SORTS.map((s) => (
                  <SingleSelectOption key={s} value={s}>
                    {translate(`logs.sort.${s.replace(":", ".")}` as any)}
                  </SingleSelectOption>
                ))}
              </SingleSelect>
            </Box>
            {hasFilters && (
              <Button variant="tertiary" size="L" onClick={resetFilters}>
                {translate("logs.filter.reset")}
              </Button>
            )}
          </Flex>

          {error && (
            <Box padding={4} background="danger100" hasRadius>
              <Typography textColor="danger700">{translate("logs.error")}</Typography>
            </Box>
          )}

          <Table colCount={8} rowCount={logs.length + 1}>
            <Thead>
              <Tr>
                <Th>
                  <Typography variant="sigma">{translate("logs.column.date")}</Typography>
                </Th>
                <Th>
                  <Typography variant="sigma">{translate("logs.column.status")}</Typography>
                </Th>
                <Th>
                  <Typography variant="sigma">{translate("logs.column.request")}</Typography>
                </Th>
                <Th>
                  <Typography variant="sigma">{translate("logs.column.action")}</Typography>
                </Th>
                <Th>
                  <Typography variant="sigma">{translate("logs.column.requester")}</Typography>
                </Th>
                <Th>
                  <Typography variant="sigma">{translate("logs.column.duration")}</Typography>
                </Th>
                <Th>
                  <Typography variant="sigma">{translate("logs.column.ip")}</Typography>
                </Th>
                <Th>
                  <Typography variant="sigma" style={{ visibility: "hidden" }}>
                    {translate("logs.view")}
                  </Typography>
                </Th>
              </Tr>
            </Thead>
            <Tbody>
              {loading && logs.length === 0 && (
                <Tr>
                  <Td colSpan={8}>
                    <Flex justifyContent="center" padding={6}>
                      <Loader small>{translate("logs.loading")}</Loader>
                    </Flex>
                  </Td>
                </Tr>
              )}
              {!loading && !error && logs.length === 0 && (
                <Tr>
                  <Td colSpan={8}>
                    <Flex justifyContent="center" padding={6}>
                      <Typography textColor="neutral600">
                        {translate(hasFilters ? "logs.empty.filtered" : "logs.empty")}
                      </Typography>
                    </Flex>
                  </Td>
                </Tr>
              )}
              {logs.map((log) => {
                const requester = getRequester(log);
                return (
                  <Tr key={log.id} onClick={() => setSelectedId(log.id)} style={{ cursor: "pointer" }}>
                    <Td>
                      <Typography textColor="neutral800" style={{ whiteSpace: "nowrap" }}>
                        {formatDate(log.createdAt, { dateStyle: "medium", timeStyle: "medium" })}
                      </Typography>
                    </Td>
                    <Td>
                      <StatusBadge status={log.statusCode} />
                    </Td>
                    <Td style={{ maxWidth: 360 }}>
                      <Typography textColor="neutral800" ellipsis title={`${log.method} ${log.url ?? ""}`}>
                        <strong>{log.method}</strong> {log.url}
                      </Typography>
                    </Td>
                    <Td style={{ maxWidth: 220 }}>
                      <Typography textColor="neutral800" ellipsis>
                        {log.action ?? "–"}
                      </Typography>
                    </Td>
                    <Td style={{ maxWidth: 220 }}>
                      <Typography
                        textColor={requester.type === "anonymous" ? "neutral500" : "neutral800"}
                        ellipsis
                      >
                        {requester.type === "user" && requester.label}
                        {requester.type === "token" &&
                          translate("logs.requester.token", { name: requester.label })}
                        {requester.type === "anonymous" && translate("logs.requester.anonymous")}
                      </Typography>
                    </Td>
                    <Td>
                      <Typography textColor="neutral800" style={{ whiteSpace: "nowrap" }}>
                        {formatDuration(log.duration)}
                      </Typography>
                    </Td>
                    <Td>
                      <Typography textColor="neutral800">{log.ip ?? "–"}</Typography>
                    </Td>
                    <Td onClick={(e: React.MouseEvent) => e.stopPropagation()}>
                      <IconButton
                        label={translate("logs.view")}
                        variant="ghost"
                        onClick={() => setSelectedId(log.id)}
                      >
                        <Eye />
                      </IconButton>
                    </Td>
                  </Tr>
                );
              })}
            </Tbody>
          </Table>

          <Flex justifyContent="space-between" alignItems="center" gap={4} wrap="wrap">
            <Flex gap={2} alignItems="center">
              <Box style={{ width: 90 }}>
                <SingleSelect
                  aria-label={translate("logs.pageSize")}
                  value={String(pageSize)}
                  onChange={(v: string | number) => setPageSize(Number(v))}
                  size="S"
                >
                  {PAGE_SIZES.map((size) => (
                    <SingleSelectOption key={size} value={String(size)}>
                      {size}
                    </SingleSelectOption>
                  ))}
                </SingleSelect>
              </Box>
              <Typography textColor="neutral600">{translate("logs.perPage")}</Typography>
            </Flex>
            <Flex gap={2} alignItems="center">
              <Button
                variant="tertiary"
                disabled={page <= 1 || loading}
                onClick={() => setPage(Math.max(1, page - 1))}
              >
                {translate("logs.previous")}
              </Button>
              <Typography textColor="neutral600">{translate("logs.pageOf", { page, pageCount })}</Typography>
              <Button
                variant="tertiary"
                disabled={page >= pageCount || loading}
                onClick={() => setPage(Math.min(pageCount, page + 1))}
              >
                {translate("logs.next")}
              </Button>
            </Flex>
          </Flex>
        </Flex>
      </Layouts.Content>
      <LogDetailsModal logId={selectedId} onClose={() => setSelectedId(null)} />
    </Page.Main>
  );
};

export { LogsPage };
