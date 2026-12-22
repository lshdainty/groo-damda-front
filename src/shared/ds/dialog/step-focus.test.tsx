import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
} from "./dialog";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/*
 * 두 단계 표면의 초점(bottom-sheet.md "초점 · 뒤로 가기") — ds 가 맡는다(useStepFocus).
 *   들어가면 새 단계 제목 · ← 로 돌아오면 앞 단계에서 누른 자리(다시 그려졌으면 같은 자리) · 그 자리가 없으면 앞 단계 제목 ·
 *   새 단계가 제 첫 자리를 정했으면 그대로 · 같은 깊이에서 단계가 바뀌면(stepKey) 새 단계 제목 · 셋째 단계(step 2)에서 돌아오기.
 */

let container: HTMLDivElement;
let root: Root;
let wide = false;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  window.history.replaceState(null, "");
  window.matchMedia = ((query: string) => ({
    matches: wide && query.includes("1280px"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  await new Promise((r) => setTimeout(r, 50));
});

type Step = "list" | "form" | "sub" | "done";

function Flow({
  hideOpener = false,
  autoField = false,
  explicitDepth = true,
}: {
  hideOpener?: boolean;
  autoField?: boolean;
  /** 셋째 단계에 깊이 2 를 주는지 — 아니면 열쇠만 바꾸고 ← 로 방향을 가른다 */
  explicitDepth?: boolean;
}) {
  const [step, setStep] = useState<Step>("list");
  const [count, setCount] = useState(0);
  const [account, setAccount] = useState("");
  const title =
    step === "list"
      ? "종목"
      : step === "form"
        ? "매수"
        : step === "sub"
          ? "결제 계좌"
          : "완료";
  return (
    <ResponsiveDialog open>
      <ResponsiveDialogContent
        title={title}
        onBack={
          step === "list"
            ? undefined
            : () => setStep(step === "sub" ? "form" : "list")
        }
        step={step === "sub" && explicitDepth ? 2 : undefined}
        stepKey={step === "done" || step === "sub" ? step : undefined}
      >
        <ResponsiveDialogBody>
          {step === "list" ? (
            <>
              {/* 다시 그릴 때마다 새 요소 — 글 · data-* 로 같은 자리를 찾는다 */}
              <button
                key={count}
                type="button"
                data-pick="A"
                onClick={() => setStep("form")}
              >
                가람
              </button>
              {!hideOpener && (
                <button
                  type="button"
                  data-pick="B"
                  onClick={() => {
                    setCount((n) => n + 1);
                    setStep("form");
                  }}
                >
                  삼성
                </button>
              )}
            </>
          ) : step === "form" ? (
            <>
              {autoField && <AutoField />}
              <button type="button" onClick={() => setStep("sub")}>
                <span>계좌 고르기</span>
                {account && <span>{account}</span>}
              </button>
              <button type="button" onClick={() => setStep("done")}>
                기록
              </button>
            </>
          ) : step === "sub" ? (
            <button
              type="button"
              onClick={() => {
                setAccount("입출금");
                setStep("form");
              }}
            >
              입출금
            </button>
          ) : (
            <p>기록했어요</p>
          )}
        </ResponsiveDialogBody>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function AutoField() {
  return (
    <input
      aria-label="수량"
      ref={(el) => {
        el?.focus();
      }}
    />
  );
}

const titleNow = () =>
  document.querySelector<HTMLElement>(
    "[data-slot=bottom-sheet-title],[data-slot=dialog-title]",
  )!;
const btn = (text: string) =>
  Array.from(
    document.querySelectorAll<HTMLButtonElement>("[role=dialog] button"),
  ).find((b) => b.textContent?.trim() === text)!;
const back = () =>
  document.querySelector<HTMLElement>(
    "[data-slot=bottom-sheet-back],[data-slot=dialog-back]",
  )!;
const press = (el: HTMLElement) => act(() => el.click());

for (const surface of ["시트", "1280 대화상자"] as const) {
  describe(`두 단계 초점 — ${surface}`, () => {
    beforeEach(() => {
      wide = surface !== "시트";
    });

    it("안 단계에서 골라 돌아오면 값만 바뀐 그 단추(첫 글이 같은 자리)", () => {
      act(() => root.render(<Flow />));
      press(btn("가람"));
      press(btn("계좌 고르기"));
      press(btn("입출금"));
      expect(titleNow().textContent).toContain("매수");
      const picked = btn("계좌 고르기입출금");
      expect(picked).toBeTruthy();
      expect(document.activeElement).toBe(picked);
    });

    it("들어가면 새 단계 제목 · ← 로 돌아오면 누른 단추(다시 그려진 같은 자리)", () => {
      act(() => root.render(<Flow />));
      press(btn("삼성"));
      expect(document.activeElement).toBe(titleNow());
      expect(titleNow().textContent).toContain("매수");
      press(back());
      expect(document.activeElement).toBe(btn("삼성"));
    });

    it("앞 단계 단추가 다시 그려져 새 요소여도 글 · data-* 가 같은 자리로", () => {
      act(() => root.render(<Flow />));
      const before = btn("가람");
      press(before);
      press(back());
      // key 가 같아 그대로일 수도, 바뀌었을 수도 있다 — 어느 쪽이든 그 글의 단추
      expect(document.activeElement?.textContent).toBe("가람");
    });

    it("누른 단추가 돌아온 단계에 없으면 그 단계의 제목", () => {
      act(() => root.render(<Flow />));
      press(btn("삼성"));
      act(() => root.render(<Flow hideOpener />));
      press(back());
      expect(document.activeElement).toBe(titleNow());
      expect(titleNow().textContent).toContain("종목");
    });

    it("새 단계가 제 첫 자리(입력 칸)를 정했으면 그대로 둔다", () => {
      act(() => root.render(<Flow autoField />));
      press(btn("가람"));
      expect(document.activeElement?.getAttribute("aria-label")).toBe("수량");
    });

    for (const explicitDepth of [true, false]) {
      it(
        explicitDepth
          ? "셋째 단계(깊이 2) — 들어가면 제목, ← 로 둘째 단계의 누른 단추, 다시 ← 로 첫 단계의 누른 단추"
          : "셋째 단계(깊이는 같고 열쇠만 바뀜) — ← 를 누른 것으로 돌아오기를 가른다",
        () => {
          act(() => root.render(<Flow explicitDepth={explicitDepth} />));
          press(btn("가람"));
          press(btn("계좌 고르기"));
          expect(document.activeElement).toBe(titleNow());
          expect(titleNow().textContent).toContain("결제 계좌");
          press(back());
          expect(titleNow().textContent).toContain("매수");
          expect(document.activeElement).toBe(btn("계좌 고르기"));
          press(back());
          expect(document.activeElement).toBe(btn("가람"));
        },
      );
    }

    it("같은 깊이에서 단계가 바뀌면(stepKey) 새 단계 제목 — 누른 단추가 사라져도 표면 밖으로 빠지지 않는다", () => {
      act(() => root.render(<Flow />));
      press(btn("가람"));
      press(btn("기록"));
      expect(document.activeElement).toBe(titleNow());
      expect(titleNow().textContent).toContain("완료");
    });
  });
}
