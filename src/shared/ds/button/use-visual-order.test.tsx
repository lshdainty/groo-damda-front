// 쌓인 바닥 버튼의 Tab · 낭독 차례 — 보이는 차례와 같다(디자인시스템 판정 2026-12-31).
// jsdom 은 배치를 하지 않아 줄바꿈 거꾸로가 놓는 자리를 흉내 낸다: CSS order 를 따라 늘어놓고, 한 줄에 perLine 개씩 아래부터 쌓는다.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DialogFooter } from "@/shared/ds/dialog";
import { Button } from "./button";
import { ResponsivePair } from "./responsive-pair";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;
/** 아래 줄부터 한 줄에 드는 버튼 수 */
let perLine: number[] = [9];
const observers = new Set<() => void>();

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  perLine = [9];
  observers.clear();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      run: () => void;
      constructor(run: () => void) {
        this.run = run;
      }
      observe() {
        observers.add(this.run);
      }
      unobserve() {}
      disconnect() {
        observers.delete(this.run);
      }
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const all = [...(this.parentElement?.children ?? [])] as HTMLElement[];
      const placed = all
        .map((el, i) => ({ el, i, order: Number(el.style.order || 0) }))
        .sort((a, b) => a.order - b.order || a.i - b.i);
      let at = placed.findIndex((p) => p.el === this);
      let line = 0;
      while (at >= (perLine[line] ?? 9)) at -= perLine[line++] ?? 9;
      return new DOMRect(at * 108, 1000 - line * 56, 100, 48);
    },
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const names = () =>
  [...container.querySelectorAll("button")].map((b) => b.textContent);
const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.includes(name),
  )!;
const resize = (next: number[]) =>
  act(() => {
    perLine = next;
    for (const run of observers) run();
  });

const Nothing = () => null;

for (const [name, Footer] of [
  ["ResponsivePair", ResponsivePair],
  ["DialogFooter", DialogFooter],
] as const) {
  describe(`${name} — DOM 차례`, () => {
    const pair = (loading = false) => (
      <Footer>
        <Button variant="neutralWeak">취소</Button>
        <Button loading={loading}>저장</Button>
      </Footer>
    );

    it("나란하면 [취소] [저장], 쌓이면 [저장] [취소], 다시 나란하면 처음대로", () => {
      act(() => root.render(pair()));
      expect(names()).toEqual(["취소", "저장"]);
      resize([1, 1]);
      expect(names()).toEqual(["저장", "취소"]);
      resize([9]);
      expect(names()).toEqual(["취소", "저장"]);
      expect(button("취소").style.order).toBe("");
    });

    it("처음부터 쌓여 있으면 첫 그림에서 이미 보이는 차례다", () => {
      perLine = [1, 1];
      act(() => root.render(pair()));
      expect(names()).toEqual(["저장", "취소"]);
      // 놓이는 자리는 처음 차례(order)로 정해져 그대로다
      expect(button("취소").style.order).toBe("0");
      expect(button("저장").style.order).toBe("1");
    });

    it.each(["취소", "저장"])(
      "[%s] 에 초점이 있는 채 뒤집혀도 같은 버튼에 남는다",
      (target) => {
        act(() => root.render(pair()));
        const el = button(target);
        el.focus();
        resize([1, 1]);
        expect(document.activeElement).toBe(el);
        resize([9]);
        expect(document.activeElement).toBe(el);
      },
    );

    it("로딩 중에 뒤집혀도 같은 버튼이고 로딩 · 막힘이 남는다", () => {
      act(() => root.render(pair(true)));
      const el = button("저장");
      const before = el.getAttributeNames().map((a) => [a, el.getAttribute(a)]);
      resize([1, 1]);
      expect(button("저장")).toBe(el);
      el.style.removeProperty("order");
      if (!el.getAttribute("style")) el.removeAttribute("style");
      expect(
        el.getAttributeNames().map((a) => [a, el.getAttribute(a)]),
      ).toEqual(before);
    });

    it("버튼 안의 상태는 뒤집혀도 남는다", () => {
      function Count() {
        const [n, setN] = useState(0);
        return (
          <button type="button" onClick={() => setN(n + 1)}>
            센 값 {n}
          </button>
        );
      }
      act(() =>
        root.render(
          <Footer>
            <Count />
            <Button>저장</Button>
          </Footer>,
        ),
      );
      act(() => button("센 값").click());
      resize([1, 1]);
      expect(names()).toEqual(["저장", "센 값 1"]);
    });

    it("Fragment 로 묶었거나 그리지 않는 자식(시트의 [취소])이 있어도 맞다", () => {
      act(() =>
        root.render(
          <Footer>
            <>
              <Button>삭제</Button>
              <Nothing />
              <Button>저장</Button>
            </>
          </Footer>,
        ),
      );
      resize([1, 1]);
      expect(names()).toEqual(["저장", "삭제"]);
      resize([9]);
      expect(names()).toEqual(["삭제", "저장"]);
    });

    it("셋 가운데 [저장] 만 위로 가면 [저장] [삭제] [취소], 모두 쌓이면 거꾸로", () => {
      act(() =>
        root.render(
          <Footer>
            <Button>삭제</Button>
            <Button>취소</Button>
            <Button>저장</Button>
          </Footer>,
        ),
      );
      resize([2, 1]);
      expect(names()).toEqual(["저장", "삭제", "취소"]);
      resize([1, 1, 1]);
      expect(names()).toEqual(["저장", "취소", "삭제"]);
    });

    it("쌓인 채 버튼 하나가 사라지면 처음 차례로 돌아온다", () => {
      perLine = [1, 1];
      act(() => root.render(pair()));
      act(() =>
        root.render(
          <Footer>
            <Button>저장</Button>
          </Footer>,
        ),
      );
      expect(names()).toEqual(["저장"]);
      expect(button("저장").style.order).toBe("");
    });
  });
}
