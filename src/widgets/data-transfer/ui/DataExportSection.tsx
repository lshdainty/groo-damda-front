import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { formatDateRangeParts } from "@/shared/lib/date";
import {
  Braces,
  Calendar,
  FileText,
  Receipt,
  SquareCheckBig,
  Sheet,
  Tag,
  Target,
  Wallet,
} from "lucide-react";
import { Button } from "@/shared/ds/button";
import { Checkbox } from "@/shared/ds/checkbox";
import { Field } from "@/shared/ds/field";
import { DateRangeText, lowerFirst, useDsText } from "@/shared/ds/i18n";
import { ListCheckGroup, ListCheckItem, ListDivider } from "@/shared/ds/list";
import { useWideSurface } from "@/shared/ds/overlay";
import { RadioSelectBox, RadioSelectBoxGroup } from "@/shared/ds/select-box";
import { LoadingRegion, Skeleton, useWaitPhase } from "@/shared/ds/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeletonRows,
  TableStatusRow,
} from "@/shared/ds/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ds/tabs";
import { ResultSection } from "@/shared/ds/result-section";
import { useSnackbar } from "@/shared/ds/snackbar";
import { useScrollToError } from "@/shared/hooks/useScrollToError";
import { downloadBlob } from "@/shared/lib/download";
import { PeriodField } from "@/widgets/transaction-search/ui/PeriodField";
import { DataImportSection } from "./DataImportSection";
import { ActionBar, DataSection } from "./DataTransferParts";
import { PREVIEW_TABLE, PREVIEW_TABLE_BOX } from "./preview-table";
import { ExportPreviewList } from "./ExportPreviewList";
import { usePreviewFrame } from "./use-preview-frame";
import { TYPE_SLUG, buildFilename, iso, resolveRange } from "./export-range";
import { EXPORT_NUMBER_COLUMNS, exportCellText } from "./export-cell";
import {
  downloadExport,
  ExportStalledError,
  fetchExportCounts,
  fetchExportPreview,
  type ExportDataType,
  type ExportFormat,
  type ExportPeriod,
  type ExportPreviewTable,
} from "@/features/export/api/exportApi";

// ─── 데이터 종류 / 형식 / 기간 정의 ─────────────────────────────

const DATA_TYPES: {
  v: ExportDataType;
  labelKey: string;
  Icon: React.ComponentType;
}[] = [
  { v: "EXPENSE", labelKey: "section.dataType.EXPENSE", Icon: Receipt },
  { v: "ASSET", labelKey: "section.dataType.ASSET", Icon: Wallet },
  { v: "BUDGET", labelKey: "section.dataType.BUDGET", Icon: Target },
  { v: "CATEGORY", labelKey: "section.dataType.CATEGORY", Icon: Tag },
  { v: "MEMO", labelKey: "section.dataType.MEMO", Icon: FileText },
  { v: "CALENDAR", labelKey: "section.dataType.CALENDAR", Icon: Calendar },
  { v: "TODO", labelKey: "section.dataType.TODO", Icon: SquareCheckBig },
];
const ALL_TYPES: ExportDataType[] = DATA_TYPES.map((dt) => dt.v);
// 서버 미리보기 표의 type(slug) → 종류 이름 키 — 체크 목록과 같은 이름을 쓴다
const typeLabelKey = (slug: string) =>
  DATA_TYPES.find((dt) => TYPE_SLUG[dt.v] === slug)?.labelKey ?? slug;

const FORMATS: {
  v: ExportFormat;
  label: string;
  ext: string;
  descKey: string;
  Icon: React.ComponentType;
}[] = [
  {
    v: "CSV",
    label: "CSV",
    ext: ".csv",
    descKey: "section.format.csv.desc",
    Icon: FileText,
  },
  {
    v: "EXCEL",
    label: "Excel",
    ext: ".xlsx",
    descKey: "section.format.excel.desc",
    Icon: Sheet,
  },
  {
    v: "JSON",
    label: "JSON",
    ext: ".json",
    descKey: "section.format.json.desc",
    Icon: Braces,
  },
];

const PERIODS: { v: ExportPeriod; labelKey: string }[] = [
  { v: "THIS_MONTH", labelKey: "section.period.thisMonth" },
  { v: "LAST_MONTH", labelKey: "section.period.lastMonth" },
  { v: "LAST_3_MONTHS", labelKey: "section.period.last3m" },
  { v: "THIS_YEAR", labelKey: "section.period.thisYear" },
  { v: "CUSTOM", labelKey: "section.period.custom" },
];

// ─── 메인 섹션 ─────────────────────────────────────────────────

/** 데이터 화면의 탭 — 내보내기 · 가져오기 */
export type DataTransferMode = "export" | "import";

export function DataExportSection({
  mobile,
  mode: modeProp,
  onModeChange,
}: {
  mobile: boolean;
  /**
   * 고른 탭(제어) — 화면 머리 제목이 탭을 따라가도록 설정 화면이 든다(QA 5차: 가져오기 탭에서도 머리가 "데이터 내보내기" 였다).
   * 주지 않으면 안에서 든다
   */
  mode?: DataTransferMode;
  onModeChange?: (mode: DataTransferMode) => void;
}) {
  const { t } = useTranslation("export");
  const [inner, setInner] = useState<DataTransferMode>("export");
  const mode = modeProp ?? inner;
  const setMode = (next: DataTransferMode) => {
    setInner(next);
    onModeChange?.(next);
  };

  // 내보내기 ↔ 가져오기를 바꿔도 안의 입력(고른 파일 · 기간)이 남도록 두 칸을 모두 그려 둔다(Tabs 내용 칸 — 숨김만).
  return (
    <Tabs
      value={mode}
      onValueChange={(v) => setMode(v as DataTransferMode)}
      className="flex flex-col gap-x6"
    >
      <TabsList aria-label={t("section.tabsLabel")}>
        <TabsTrigger value="export">{t("export")}</TabsTrigger>
        <TabsTrigger value="import">{t("import.tab")}</TabsTrigger>
      </TabsList>
      <TabsContent value="export">
        <ExportPane mobile={mobile} />
      </TabsContent>
      <TabsContent value="import">
        <DataImportSection mobile={mobile} />
      </TabsContent>
    </Tabs>
  );
}

function ExportPane({ mobile }: { mobile: boolean }) {
  const { t } = useTranslation("export");
  const dsT = useDsText();
  const snackbar = useSnackbar();
  const wide = useWideSurface();
  const [format, setFormat] = useState<ExportFormat>("CSV");
  const [period, setPeriod] = useState<ExportPeriod>("THIS_MONTH");
  const [customFrom, setCustomFrom] = useState(
    iso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
  );
  const [customTo, setCustomTo] = useState(iso(new Date()));
  const [selected, setSelected] = useState<ExportDataType[]>([
    "EXPENSE",
    "ASSET",
    "BUDGET",
  ]);
  const [mask, setMask] = useState(false);

  const [counts, setCounts] = useState<Record<string, number>>({});
  const [countsError, setCountsError] = useState(false);
  const [countsTry, setCountsTry] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<ExportPreviewTable[] | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewTab, setPreviewTab] = useState<string | null>(null);
  // 가리기를 바꿔 다시 받는 중 — 옛 값은 지웠고 줄 수만 남았다(skeleton.md "다른 내용을 받을 때")
  const [previewCleared, setPreviewCleared] = useState(false);
  const clearedPhase = useWaitPhase(previewCleared);
  const activeTab =
    preview?.find((tb) => tb.type === previewTab) ?? preview?.[0] ?? null;
  // 지운 순간의 틀 — 표의 열 폭 · 가로로 민 자리, 목록 줄의 높이를 새 값이 올 때까지 지킨다
  const { regionRef, frame, measure } = usePreviewFrame(
    previewCleared,
    preview,
    activeTab?.type ?? null,
  );
  // 마지막으로 보낸 미리보기 요청 번호 — 가리기를 빨리 바꿔 응답이 거꾸로 와도 마지막 것만 그린다
  const previewSeq = useRef(0);
  const previewTitleId = useId();
  // 누른 결과(미리보기든 실패든)가 화면 밖에 서면 아무 일도 없는 것처럼 보인다 — 답이 올 때마다 하나 올려 그 구역으로 옮긴다
  const [reveals, setReveals] = useState(0);
  const resultRef = useScrollToError<HTMLElement>(reveals > 0, reveals);

  const range = useMemo(
    () => resolveRange(period, customFrom, customTo),
    [period, customFrom, customTo],
  );
  const customInvalid =
    period === "CUSTOM" && (!customFrom || !customTo || customFrom > customTo);

  const queryBody = useCallback(
    (types: ExportDataType[]) => ({
      period,
      startDate: period === "CUSTOM" ? customFrom : undefined,
      endDate: period === "CUSTOM" ? customTo : undefined,
      types,
    }),
    [period, customFrom, customTo],
  );

  // 기간 변경 시 7종 전체 건수 재조회 (디자인: 모든 행에 건수 표시).
  useEffect(() => {
    if (customInvalid) return;
    let alive = true;
    fetchExportCounts(queryBody(ALL_TYPES))
      .then((list) => {
        if (!alive) return;
        const map: Record<string, number> = {};
        list.forEach((c) => {
          map[c.type] = c.count;
        });
        setCounts(map);
        setCountsError(false);
      })
      .catch(() => {
        // 전역 토스트에 기대지 않고 자리에서 알린다(I-05 42) — 값 자리를 비우고 묶음 아래 오류 + 다시 시도
        if (alive) setCountsError(true);
      });
    return () => {
      alive = false;
    };
  }, [queryBody, customInvalid, countsTry]);

  const toggleType = (v: ExportDataType) =>
    setSelected((prev) =>
      prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v],
    );

  const allChecked = selected.length === ALL_TYPES.length;
  const parentChecked: boolean | "indeterminate" = allChecked
    ? true
    : selected.length > 0
      ? "indeterminate"
      : false;

  const totalSelectedCount = selected.reduce(
    (sum, ty) => sum + (counts[TYPE_SLUG[ty]] ?? 0),
    0,
  );

  // 가리기는 파일과 같은 값으로 보낸다 — 서버가 파일과 같은 표 경로로 가린다(QA 12-30 3)
  // clear — 다른 내용을 받는다: 그 순간 모든 표(숨은 탭 포함)의 칸 값을 지우고 줄 수만 남긴다. 표 자리는 새 값이 올 때까지 기다린다
  // reveal — 받은 뒤 그 자리로 옮긴다. [미리보기] · [다시 시도] 를 눌렀을 때다. 가리기만 바꿔 다시 받을 때는 보던 자리를 지킨다
  const loadPreview = async (
    maskValue: boolean,
    { reveal, clear = false }: { reveal: boolean; clear?: boolean },
  ) => {
    if (!selected.length || customInvalid) return;
    const seq = ++previewSeq.current;
    // 실패는 새 결과가 올 때까지 그대로 둔다 — 버튼만 로딩이다(먼저 지우면 누른 [다시 시도] 가 사라져 초점을 잃는다)
    setPreviewing(true);
    if (clear && preview) {
      if (activeTab) measure(activeTab.type);
      setPreview(preview.map((tb) => ({ ...tb, rows: tb.rows.map(() => []) })));
      setPreviewCleared(true);
    }
    try {
      const tables = await fetchExportPreview({
        ...queryBody(selected),
        mask: maskValue,
      });
      if (seq !== previewSeq.current) return;
      setPreview(tables);
      setPreviewFailed(false);
      setPreviewCleared(false);
      // 가리기만 바꿔 다시 받을 때는 보던 탭을 지킨다
      setPreviewTab((cur) =>
        cur && tables.some((tb) => tb.type === cur)
          ? cur
          : (tables[0]?.type ?? null),
      );
      if (reveal) setReveals((n) => n + 1);
    } catch {
      if (seq !== previewSeq.current) return;
      // 요청은 silent — 서버 글 대신 미리보기 자리의 고정 글 + [다시 시도]
      setPreview(null);
      setPreviewCleared(false);
      setPreviewFailed(true);
      if (reveal) setReveals((n) => n + 1);
    } finally {
      if (seq === previewSeq.current) setPreviewing(false);
    }
  };
  const handlePreview = () => loadPreview(mask, { reveal: true });

  // 미리보기가 떠 있거나 받는 중이면(실패 자리 포함) 가리기를 바꾸는 즉시 다시 받는다 — 보이는 값이 파일과 어긋나지 않게.
  // 켤 때 · 끌 때 같다 — 떠 있던 값은 그 순간 지우고 새 값을 기다린다(디자인시스템 판정: 옛 값을 남기지 않는다)
  const changeMask = (next: boolean) => {
    setMask(next);
    // 처음 받는 중이면 [미리보기] 를 누른 그 받기라 받은 뒤 옮긴다
    if (preview || previewFailed || previewing)
      void loadPreview(next, {
        reveal: !preview && !previewFailed,
        clear: true,
      });
  };

  const handleExport = async () => {
    if (!selected.length || customInvalid) return;
    setDownloading(true);
    try {
      const blob = await downloadExport({
        ...queryBody(selected),
        format,
        mask,
      });
      downloadBlob(blob, buildFilename(format, selected, range));
      snackbar.show({ message: t("section.exportDone"), tone: "neutral" });
    } catch (e) {
      // 받기가 멈췄거나 서버가 거절했다 — 서버 글은 내지 않고 고정 글 + [다시 시도](기본 6초, 겹치면 새 띠가 대신한다)
      snackbar.show({
        message:
          e instanceof ExportStalledError
            ? t("section.exportStalled")
            : t("section.exportFailed"),
        tone: "critical",
        action: { label: dsT("common.retry"), onClick: handleExport },
      });
    } finally {
      setDownloading(false);
    }
  };

  const buttonSize = wide ? "medium" : "large";

  const maskCheckbox = (
    <Checkbox
      checked={mask}
      onCheckedChange={(c) => changeMask(c === true)}
      label={t("section.maskSensitive")}
    />
  );
  const actionBar = (
    <ActionBar mobile={mobile}>
      <Button
        variant="neutralWeak"
        size={buttonSize}
        onClick={handlePreview}
        loading={previewing}
        disabled={!selected.length || customInvalid}
      >
        {t("preview")}
      </Button>
      <Button
        variant="neutralSolid"
        size={buttonSize}
        onClick={handleExport}
        loading={downloading}
        disabled={!selected.length || customInvalid}
      >
        {t("export")}
      </Button>
    </ActionBar>
  );

  return (
    <div className={mobile ? "flex flex-col gap-x6" : "flex flex-col gap-x2"}>
      {/* 1. 기간 — 모든 폭 1열 가로형(Q5 5B + 사용자 결정 10-23 Q1-A — 데스크톱 · 태블릿도 폰과 같게, "직접" 칸 값이 잘리지 않는다) */}
      <DataSection mobile={mobile} title={t("section.periodSelect")}>
        {(titleId) => (
          <RadioSelectBoxGroup
            aria-labelledby={titleId}
            columns={1}
            value={period}
            onValueChange={(v) => setPeriod(v as ExportPeriod)}
          >
            {PERIODS.map((p) => {
              const r = resolveRange(p.v, customFrom, customTo);
              // 구간은 구간 기호 뒤에서 먼저 줄을 바꾼다(ds DateRangeText — DESIGN.md 2859)
              const range =
                p.v === "CUSTOM" ? null : formatDateRangeParts(r.start, r.end);
              const sub = range ? (
                <DateRangeText start={range.start} end={range.end} />
              ) : (
                t("section.customSelect")
              );
              return (
                <RadioSelectBox
                  key={p.v}
                  value={p.v}
                  label={t(p.labelKey)}
                  description={sub}
                  layout="horizontal"
                  footer={
                    p.v === "CUSTOM" ? (
                      <PeriodField
                        from={customFrom}
                        to={customTo}
                        label={t("section.customRangeLabel")}
                        invalid={customInvalid}
                        errorMessage={t("section.rangeIncomplete")}
                        onChange={(next) => {
                          setCustomFrom(next.from);
                          setCustomTo(next.to);
                        }}
                      />
                    ) : undefined
                  }
                />
              );
            })}
          </RadioSelectBoxGroup>
        )}
      </DataSection>

      {/* 2. 데이터 종류 — 맨 위 부모 "모두" + 체크 묶음 */}
      <DataSection
        mobile={mobile}
        title={t("section.dataTypeTitle", { count: selected.length })}
        description={t("section.dataTypeDesc")}
        list
      >
        {(titleId) => (
          <>
            {/* 오류 글 · [다시 시도] 는 줄과 같은 왼쪽 24(목록 구역은 여백 없는 카드 · 폰은 페이지 여백 밖까지 폄) */}
            <Field
              invalid={countsError}
              errorMessage={t("section.countsFailed")}
              className="[&>[data-slot=field-footer]]:px-global-gutter"
            >
              <ListCheckGroup aria-labelledby={titleId}>
                <ListCheckItem
                  title={t("section.dataTypeAll")}
                  markPosition="suffix"
                  checked={parentChecked}
                  onCheckedChange={(c) =>
                    setSelected(c === true ? [...ALL_TYPES] : [])
                  }
                />
                <ListDivider />
                {DATA_TYPES.map((dt) => {
                  const cnt = counts[TYPE_SLUG[dt.v]];
                  const IconComp = dt.Icon;
                  return (
                    <ListCheckItem
                      key={dt.v}
                      prefix={<IconComp />}
                      title={t(dt.labelKey)}
                      markPosition="suffix"
                      suffixValue={
                        cnt != null ? (
                          t("section.countGeon", {
                            count: cnt.toLocaleString(),
                          })
                        ) : countsError ? undefined : (
                          <Skeleton text="t5" className="w-x10" />
                        )
                      }
                      checked={selected.includes(dt.v)}
                      onCheckedChange={() => toggleType(dt.v)}
                    />
                  );
                })}
              </ListCheckGroup>
            </Field>
            {countsError && (
              <div className="px-global-gutter pb-x3">
                <Button
                  variant="ghost"
                  size="small"
                  onClick={() => setCountsTry((n) => n + 1)}
                >
                  {dsT("common.retry")}
                </Button>
              </div>
            )}
          </>
        )}
      </DataSection>

      {/* 3. 파일 형식 — 폰은 1열 가로형, 데스크톱 · 태블릿은 3열 */}
      <DataSection
        mobile={mobile}
        title={t("fileFormat")}
        footer={
          mobile ? undefined : (
            <>
              {maskCheckbox}
              {actionBar}
            </>
          )
        }
      >
        {(titleId) => (
          <RadioSelectBoxGroup
            aria-labelledby={titleId}
            columns={mobile ? 1 : 3}
            value={format}
            onValueChange={(v) => setFormat(v as ExportFormat)}
          >
            {FORMATS.map((f) => {
              const IconComp = f.Icon;
              return (
                <RadioSelectBox
                  key={f.v}
                  value={f.v}
                  prefix={<IconComp />}
                  label={`${f.label} (${f.ext})`}
                  description={t(f.descKey)}
                  layout={mobile ? "horizontal" : "vertical"}
                  // 3열은 정보를 줄이고 컨트롤(라디오)을 뺀다(select-box.md:47 · 예제 :216 — 이 화면의 파일 형식)
                  control={mobile ? "radio" : "none"}
                />
              );
            })}
          </RadioSelectBoxGroup>
        )}
      </DataSection>

      {/* 민감 정보 가리기 + 액션 — 데스크톱은 마지막 카드 안 바닥 오른쪽, 폰은 화면 바닥 고정 */}
      {mobile && maskCheckbox}

      {previewFailed && !preview && (
        <DataSection
          mobile={mobile}
          title={t("preview")}
          id={previewTitleId}
          rootRef={resultRef}
        >
          {() => (
            <ResultSection
              kind="failure"
              size="medium"
              titleId={previewTitleId}
              title={t("section.previewFailed")}
              primaryAction={{
                label: dsT("common.retry"),
                onClick: () => void handlePreview(),
                loading: previewing,
              }}
            />
          )}
        </DataSection>
      )}

      {/* 미리보기 결과 — 768 이상은 표, 767 이하는 List 줄(table.md "768 미만은 List 줄로") */}
      {preview && activeTab && (
        <DataSection
          mobile={mobile}
          title={t("preview")}
          id={previewTitleId}
          rootRef={resultRef}
        >
          {() => {
            const previewBody = (
              <Tabs
                value={activeTab.type}
                onValueChange={setPreviewTab}
                className="flex flex-col gap-x3"
              >
                <TabsList layout="hug" aria-label={t("section.previewTabs")}>
                  {preview.map((tbl) => (
                    <TabsTrigger key={tbl.type} value={tbl.type}>
                      {t(typeLabelKey(tbl.type))}{" "}
                      {tbl.totalCount.toLocaleString()}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {preview.map((tbl) => (
                  <TabsContent key={tbl.type} value={tbl.type}>
                    {mobile ? (
                      <ExportPreviewList
                        t={t}
                        table={tbl}
                        cleared={previewCleared}
                        quiet={clearedPhase === "quiet"}
                        rowFrames={
                          frame?.type === tbl.type ? frame.rows : undefined
                        }
                      />
                    ) : (
                      <Table
                        className={PREVIEW_TABLE_BOX}
                        tableClassName={PREVIEW_TABLE}
                        caption={`${t("preview")} ${lowerFirst(t(typeLabelKey(tbl.type)))}`}
                      >
                        <TableHeader>
                          <TableRow>
                            {tbl.columns.map((c, ci) => {
                              // 기다리는 동안 머리 줄은 고정 틀 — 지운 순간의 열 폭 그대로(skeleton.md "다른 내용을 받을 때")
                              const w =
                                frame?.type === tbl.type
                                  ? frame.cols[ci]
                                  : undefined;
                              return (
                                <TableHead
                                  key={c.key}
                                  align={
                                    EXPORT_NUMBER_COLUMNS.has(c.key)
                                      ? "end"
                                      : "start"
                                  }
                                  style={
                                    w ? { width: w, minWidth: w } : undefined
                                  }
                                >
                                  {t(`section.column.${c.key}`)}
                                </TableHead>
                              );
                            })}
                          </TableRow>
                        </TableHeader>
                        <TableBody
                          className={
                            previewCleared &&
                            tbl.rows.length > 0 &&
                            clearedPhase === "quiet"
                              ? "invisible"
                              : undefined
                          }
                        >
                          {tbl.rows.length === 0 ? (
                            <TableStatusRow>
                              <ResultSection
                                size="medium"
                                icon={<FileText />}
                                title={t("section.previewEmptyTitle")}
                                description={t("section.noData")}
                              />
                            </TableStatusRow>
                          ) : previewCleared ? (
                            // 지금 줄 수 그대로 — 0 ~ 1초는 보이지 않게(높이는 지킨다), 1초부터 스켈레톤
                            <TableSkeletonRows
                              rows={tbl.rows.length}
                              columns={tbl.columns.map((c) => ({
                                align: EXPORT_NUMBER_COLUMNS.has(c.key)
                                  ? "end"
                                  : "start",
                              }))}
                            />
                          ) : (
                            tbl.rows.map((row, ri) => (
                              <TableRow key={ri}>
                                {row.map((cell, ci) => {
                                  const col = tbl.columns[ci];
                                  return (
                                    <TableCell
                                      key={ci}
                                      align={
                                        col &&
                                        EXPORT_NUMBER_COLUMNS.has(col.key)
                                          ? "end"
                                          : "start"
                                      }
                                    >
                                      {exportCellText(
                                        t,
                                        col?.kind ?? "text",
                                        cell,
                                      )}
                                    </TableCell>
                                  );
                                })}
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    )}
                  </TabsContent>
                ))}
                <p className="m-0 text-t4 text-fg-neutral-subtle">
                  {t("section.previewFooter", {
                    rows: activeTab.rows.length.toLocaleString(),
                    // 고른 종류 수 — 서버가 빈 종류의 표를 빼도 바뀌지 않는다(앱과 같은 셈). 합계는 고른 종류 건수 합(빈 종류 0)
                    types: selected.length.toLocaleString(),
                    total: totalSelectedCount.toLocaleString(),
                    // 영어는 수가 둘이라 칸마다 따로 단 · 복수("Top 1 row" · "1 selected type") — 복수형은 count(숫자)로 고른다
                    rowsText: t("section.previewRows", {
                      count: activeTab.rows.length,
                      countText: activeTab.rows.length.toLocaleString(),
                    }),
                    typesText: t("section.previewTypes", {
                      count: selected.length,
                      countText: selected.length.toLocaleString(),
                    }),
                  })}
                </p>
              </Tabs>
            );
            // 기다리는 동안도 제목 · 탭 · 머리 줄 · 표 아래 글은 그대로 보인다 — 영역의 0 ~ 1초 숨김을 풀고 본문만 숨긴다.
            // 영역은 aria-busy 와 화면의 상태 글("불러오는 중…")을 맡는다. 실패는 위 실패 상자(+ 다시 시도)다
            return (
              <LoadingRegion
                ref={regionRef}
                pending={previewCleared}
                phase={clearedPhase}
                fallback={previewBody}
                className="[&>*]:visible"
              >
                {previewBody}
              </LoadingRegion>
            );
          }}
        </DataSection>
      )}
      {/* 폰 바닥 바는 pane 의 마지막 자식 — 미리보기가 떠도 화면 바닥을 떠나지 않는다 */}
      {mobile && actionBar}
    </div>
  );
}
