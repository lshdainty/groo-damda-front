// 못다 켠 별 — 남은 할 일이 없을 때, 모은 날만 "별을 모두 켰어요"(QA 12-25 F6)
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReportModel } from "../model/use-report-model";
import { MissedSection } from "./report-parts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: (ns: string) => ({
    t: (k: string) => `${ns}:${k}`,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function model(isToday: boolean, collected: boolean): ReportModel {
  return {
    isToday,
    missed: [],
    todayQ: { data: { collected } },
  } as unknown as ReportModel;
}

describe("못다 켠 별 — 남은 할 일 0", () => {
  it("오늘 모았으면 별을 모두 켰다", () => {
    act(() =>
      root.render(<MissedSection m={model(true, true)} place="band" />),
    );
    expect(container.textContent).toContain("constellation:report.missedNone");
    expect(container.textContent).not.toContain("todo:remain.none");
  });

  it("오늘 못 모았으면(0/4) 남은 할 일이 없다는 글만", () => {
    act(() =>
      root.render(<MissedSection m={model(true, false)} place="band" />),
    );
    expect(container.textContent).toContain("todo:remain.none");
    expect(container.textContent).not.toContain(
      "constellation:report.missedNone",
    );
  });

  it("지난날은 구역을 그리지 않는다", () => {
    act(() =>
      root.render(<MissedSection m={model(false, false)} place="band" />),
    );
    expect(container.textContent).toBe("");
  });
});
