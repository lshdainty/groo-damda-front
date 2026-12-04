import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { BottomSheet, BottomSheetContent } from "@/shared/ds/bottom-sheet";
import { ScrollFog } from "@/shared/ds/scroll-fog";
import { Field } from "@/shared/ds/field";
import { InputButton, useInputButtonSurface } from "@/shared/ds/input-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ds/popover";
import { focusSearchableList } from "@/shared/ds/searchable-list";

/** Searchable List 에 주는 틀 — 검색칸은 위에 붙고 그 아래 결과 영역(`PickResults`)만 스크롤한다 */
export const PICK_LIST = "flex min-h-0 flex-1 flex-col";

/**
 * 결과 영역 — 넘치면 이 안에서 스크롤하고 끝을 흐린다(검색칸 위로 줄이 비치지 않게 검색칸은 밖에 둔다).
 * 흐림은 결과가 있을 때만(`fog` — 받는 동안 남긴 이전 결과 · 줄 스켈레톤 포함). 0건 · 실패(안내와 그 아래 "직접 추가" 줄)는
 * 같은 자리에서 흐림 없이 스크롤만 한다 — 키보드로 결과 자리가 짧아지면 "직접 추가" 줄이 아래 흐림(80)에 덮였다
 * (searchable-list.md "끝 흐림은 결과에만")
 */
export function PickResults({
  fog,
  children,
}: {
  fog: boolean;
  children: ReactNode;
}) {
  return (
    <ScrollFog use="overlayBody" fog={fog} className="min-h-0 flex-1">
      {children}
    </ScrollFog>
  );
}

/**
 * 고르기 표면(I-17 18 ~ 20) — 누르는 것(trigger)이 1280 미만은 폼 시트 위 고르기 시트(검색칸 초점), 이상은 그 자리 Popover 를 연다
 * (대화상자 안에서는 겹치지 않는다). 내용은 Searchable List 이고 고르면 `close()` 로 닫는다. 내용 컴포넌트는 닫히면 사라지므로
 * 검색어 · 스위치 같은 찾는 동안의 상태는 그 안에 두면 열 때마다 새로 시작한다.
 */
export function PickerSurface({
  trigger,
  surfaceTitle,
  children,
}: {
  trigger: (api: { open: boolean; show: () => void }) => ReactNode;
  surfaceTitle: string;
  children: (api: { close: () => void }) => ReactNode;
}) {
  const surface = useInputButtonSurface();
  const [open, setOpen] = useState(false);
  const node = trigger({ open, show: () => setOpen(true) });
  const body = children({ close: () => setOpen(false) });
  return surface === "sheet" ? (
    <BottomSheet open={open} onOpenChange={setOpen}>
      {node}
      {/* 검색 시트 — 처음부터 화면 높이의 90% 로 고정(fixedHeight), 거르기 · 받는 중 · 0건 · 실패 동안 검색칸이 제자리 */}
      <BottomSheetContent
        title={surfaceTitle}
        fixedHeight
        onOpenAutoFocus={focusSearchableList}
      >
        {/* 본문 틀 없이 바로 — 검색칸은 위에 붙고(스크롤 밖), 끝 흐림은 결과 목록만(`PickResults`). 줄 · 검색칸이 제 24 를 가진다 */}
        <div className="flex min-h-0 flex-1 flex-col">{body}</div>
      </BottomSheetContent>
    </BottomSheet>
  ) : (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{node}</PopoverTrigger>
      {/* 검색 팝오버 — 처음부터 최대 높이(600 과 남은 공간 중 작은 쪽)로 고정(fixedHeight) */}
      <PopoverContent
        aria-label={surfaceTitle}
        align="start"
        fixedHeight
        onOpenAutoFocus={focusSearchableList}
      >
        <div className="flex min-h-0 flex-1 flex-col">{body}</div>
      </PopoverContent>
    </Popover>
  );
}

/** 검색해서 고르는 칸 — Field + Input Button 이 고르기 표면을 연다 */
export function PickerField({
  label,
  indicator,
  value,
  placeholder,
  surfaceTitle,
  invalid,
  errorMessage,
  children,
}: {
  label: string;
  indicator?: string;
  invalid?: boolean;
  errorMessage?: string;
  value?: string | null;
  placeholder: string;
  surfaceTitle: string;
  children: (api: { close: () => void }) => ReactNode;
}) {
  return (
    <Field
      label={label}
      indicator={indicator}
      invalid={invalid}
      errorMessage={errorMessage}
    >
      <PickerSurface
        surfaceTitle={surfaceTitle}
        trigger={({ open, show }) => (
          <InputButton
            value={value}
            placeholder={placeholder}
            suffixIcon={<ChevronDown />}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={show}
          />
        )}
      >
        {children}
      </PickerSurface>
    </Field>
  );
}
