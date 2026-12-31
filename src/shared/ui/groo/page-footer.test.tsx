// 화면 바닥 버튼 자리 — 스낵바가 버튼 위 8(선이 있으면 선 위 8)에 선다. 바닥에 버튼을 고정한 화면은 이 부품으로만 둔다
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, ResponsivePair } from "@/shared/ds/button";
import { SnackbarProvider } from "@/shared/ds/snackbar";
import { PageFooter } from "./page-footer";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(
    800,
  );
  // 바닥 띠 724 ~ 800 · 버튼(짝이면 짝 전체) 736 ~ 784
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const footer = this.dataset.slot === "page-footer";
      const button = this.closest("[data-slot=page-footer]") && !footer;
      return (
        footer
          ? { top: 724, bottom: 800, width: 375, height: 76 }
          : button
            ? { top: 736, bottom: 784, width: 327, height: 48 }
            : { top: 0, bottom: 0, width: 0, height: 0 }
      ) as DOMRect;
    },
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const avoid = (node: ReactNode) => {
  act(() => root.render(<SnackbarProvider>{node}</SnackbarProvider>));
  return document
    .querySelector<HTMLElement>("[data-slot=snackbar-region]")!
    .style.getPropertyValue("--snackbar-avoid");
};

describe("PageFooter — 스낵바가 피할 자리", () => {
  it("선이 없으면 버튼 윗변 위 8 이다 — 위 여백 12 는 세지 않는다", () => {
    expect(
      avoid(
        <PageFooter>
          <Button>적용</Button>
        </PageFooter>,
      ),
    ).toBe("64px");
  });

  it("짝 버튼은 짝의 윗변이다 — 큰 글자에서 쌓이면 위 버튼 위 8", () => {
    expect(
      avoid(
        <PageFooter>
          <ResponsivePair>
            <Button>미리보기</Button>
            <Button>내보내기</Button>
          </ResponsivePair>
        </PageFooter>,
      ),
    ).toBe("64px");
  });

  it("위에 선이 있으면(divided) 선 위 8 이다", () => {
    expect(
      avoid(
        <PageFooter divided>
          <Button>저장</Button>
        </PageFooter>,
      ),
    ).toBe("76px");
    expect(
      container.querySelector("[data-slot=page-footer]")!.className,
    ).toContain("border-t");
  });
});

// 새 화면이 빠뜨리지 않게 소스를 훑는다 — 앱 page_footer_snackbar_test.dart 의 마지막 묶음과 같은 뜻
describe("바닥에 버튼을 고정한 화면은 PageFooter 로만 둔다", () => {
  /** 화면 본문 전체의 아래 여백 — 버튼을 고정한 것이 아니다 */
  const BODY = [
    "src/pages/settings/ui/SettingsMobileMenu.tsx",
    "src/pages/night-sky/ui/ForestReportPage.tsx",
    "src/widgets/account-settings/ui/AccountSection.tsx",
    "src/widgets/account-settings/ui/DevicesSection.tsx",
    "src/widgets/account-settings/ui/AppearanceSection.tsx",
  ];
  const files = ["src/pages", "src/widgets", "src/features"].flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".tsx") && !f.includes(".test."))
      .map((f) => join(dir, f)),
  );
  const withoutFooter = (s: string) =>
    s.replace(/<PageFooter\b[^>]*>/g, "<PageFooter>");

  it("sticky bottom · 아래 안전 영역을 손으로 준 바닥이 없다", () => {
    const bad = files.filter((f) => {
      const s = withoutFooter(readFileSync(f, "utf8"));
      return (
        /["'`\s](sticky|fixed)\s[^"'`]*\bbottom-/.test(s) ||
        (!BODY.includes(f) && s.includes("safe-area-inset-bottom"))
      );
    });
    expect(bad).toEqual([]);
  });

  it("화면이 SnackbarAvoidOverlap 을 직접 쓰는 곳은 탭 바뿐이다", () => {
    expect(
      files.filter((f) =>
        readFileSync(f, "utf8").includes("<SnackbarAvoidOverlap"),
      ),
    ).toEqual(["src/widgets/layout/ui/AppTabBar.tsx"]);
  });
});
