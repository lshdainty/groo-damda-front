import * as React from "react";

import { mergeRefs } from "@/shared/ds/overlay";

import { useSearchableList } from "./searchable-list-context";
import { optionsOf, revealOption } from "./searchable-list-dom";

/*
 * 검색칸의 키보드 · ARIA — SearchableListInput(묶음 안 밑줄 칸)과 바깥 칸(SearchableListAnchor — 화면의 Input)이 함께 쓴다.
 * groo-design recipes/shadcn/components/ui/searchable-list.tsx 의 useSearchableListField 를 옮겼다. 훅이라 컴포넌트 파일 밖에 둔다
 * (컴포넌트 파일은 컴포넌트만 내보낸다 — 빠른 새로 고침). 손 메모이제이션은 걷었다(React Compiler).
 */

/** useSearchableListField 가 돌려주는 값 — 입력(<input> · Input)에 그대로 펼친다 */
export interface SearchableListFieldProps {
  ref: (node: HTMLInputElement | null) => void;
  value: string;
  onChange: React.ChangeEventHandler<HTMLInputElement>;
  onKeyDown: React.KeyboardEventHandler<HTMLInputElement>;
  role: "combobox";
  "aria-expanded": boolean;
  "aria-controls": string | undefined;
  "aria-autocomplete": "list";
  "aria-activedescendant": string | undefined;
  autoComplete: "off";
  spellCheck: false;
}

export interface UseSearchableListFieldOptions {
  /** 입력의 ref — 돌려주는 ref 와 합친다 */
  ref?: React.Ref<HTMLInputElement>;
  /** 먼저 받는 키 — preventDefault 하면 묶음의 키 처리를 건너뛴다 */
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

/**
 * 검색칸의 키보드 · ARIA. SearchableList 안에서 부른다.
 * 글자는 거르고 · ↓ ↑ 는 강조만 옮기고(끝에서 멈춘다) · Enter 는 강조한 줄을 고른다(강조가 없으면 아무것도 하지 않고 폼을 제출하지 않는다).
 * Esc 는 놓인 자리를 따른다 — sheet · inline 은 검색어가 있으면 지우고(비었으면 시트 · 팝오버가 닫는다), anchored 는 Popover 만 닫고
 * 글자 · 초점을 칸에 남긴다. 글자를 조합하는 동안(한글)의 키는 조합의 것이다.
 */
export function useSearchableListField(
  options: UseSearchableListFieldOptions = {},
): SearchableListFieldProps {
  const ctx = useSearchableList("useSearchableListField");
  const { ref: outerRef, onKeyDown } = options;
  const anchored = ctx.placement === "anchored";
  // Esc 의 창 수준 처리가 부를 때의 최신 문맥 — 그릴 때마다 맞춘다
  const latest = React.useRef(ctx);
  React.useEffect(() => {
    latest.current = ctx;
  });

  // Esc(sheet · inline) — 검색어가 있으면 지운다. 시트 · 팝오버(Radix)는 문서에서 먼저 Esc 를 받아 닫으므로 창(window)에서 더 먼저 받아
  // 막아 둔다(막힌 Esc 는 닫지 않는다). 비었으면 그대로 두어 시트 · 팝오버가 닫힌다. 바깥 칸은 Popover 가 Esc 로 닫히게 둔다
  React.useEffect(() => {
    if (anchored) return;
    const onEscape = (e: KeyboardEvent) => {
      const now = latest.current;
      if (
        e.key !== "Escape" ||
        e.isComposing ||
        e.target !== now.inputRef.current ||
        now.query === ""
      )
        return;
      e.preventDefault();
      now.changeQuery("");
    };
    window.addEventListener("keydown", onEscape, true);
    return () => window.removeEventListener("keydown", onEscape, true);
  }, [anchored]);

  // 입력의 ref — 묶음의 칸 자리(inputRef)와 부르는 쪽의 ref 를 함께 채운다
  const ref = mergeRefs(outerRef, ctx.inputRef);

  const move = (step: 1 | -1) => {
    const options = optionsOf(ctx.listboxRef.current);
    if (options.length === 0) return;
    const at = options.findIndex((o) => o.id === ctx.highlighted);
    const next =
      at < 0
        ? step === 1
          ? 0
          : options.length - 1
        : Math.min(options.length - 1, Math.max(0, at + step));
    const option = options[next];
    if (!option) return;
    ctx.highlight(option.id, "keyboard");
    // 묶음 안 검색칸은 목록 위에 붙어 있다 — 그 아래로 보이게(바깥 칸은 칸이 목록 밖이라 그냥 보이게)
    revealOption(
      option,
      ctx.inputRef.current?.closest<HTMLElement>(
        '[data-slot="searchable-list-field"]',
      ) ?? null,
      "nearest",
    );
  };

  // 바깥 칸은 열린 동안만 목록이 문서에 있다
  const expanded = anchored ? ctx.open : true;
  return {
    ref,
    value: ctx.query,
    onChange: (e) => ctx.changeQuery(e.target.value),
    onKeyDown: (e) => {
      onKeyDown?.(e);
      // 글자를 조합하는 동안(한글)의 키는 조합의 것이다
      if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229)
        return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        move(e.key === "ArrowDown" ? 1 : -1);
      } else if (e.key === "Enter") {
        // 강조가 없으면 아무것도 하지 않는다 — 폼을 제출하지 않는다
        e.preventDefault();
        const option = ctx.highlighted
          ? document.getElementById(ctx.highlighted)
          : null;
        const value = option?.getAttribute("data-value");
        if (value != null) ctx.select(value);
      } else if (e.key === "Escape" && anchored && ctx.open) {
        // 바깥 칸 — Popover 만 닫는다(글자 · 초점은 칸에 그대로)
        e.preventDefault();
        ctx.setOpen(false);
      }
    },
    role: "combobox",
    "aria-expanded": expanded,
    "aria-controls": expanded ? ctx.listboxId : undefined,
    "aria-autocomplete": "list",
    "aria-activedescendant": ctx.highlighted ?? undefined,
    autoComplete: "off",
    spellCheck: false,
  };
}
