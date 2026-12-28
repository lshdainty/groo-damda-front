// 관측 결과 한 줄 — 오늘 목표를 다 채워 모았으면 밤하늘 화면과 같은 출처(오늘 하늘의 collected)로 "수집!" 이다(QA 12-25 F7)
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReportModel } from "../model/use-report-model";
import { ResultSection } from "./report-parts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k} ${JSON.stringify(o)}` : k,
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

const sculptor = {
  rowId: 1,
  constellationKey: "sculptor",
  name: "조각가자리",
  nameEn: "Sculptor",
  description: null,
  descriptionEn: null,
  colorKey: "blue",
  starCount: 4,
  starMap: '{"pts":[[0,0],[10,10]],"edges":[[0,1]]}',
  sortOrder: 1,
};

function model(over: Partial<Record<string, unknown>>): ReportModel {
  return {
    isToday: true,
    todayName: "조각가자리",
    pts: 4,
    goal: 4,
    grownEntry: null,
    selSky: undefined,
    todayQ: {
      data: { constellation: sculptor, collected: true, streak: 0 },
    },
    ...over,
  } as unknown as ReportModel;
}

function text() {
  return container.textContent ?? "";
}

describe("관측 결과", () => {
  it("오늘 모았으면 진행 중이 아니라 수집", () => {
    act(() => root.render(<ResultSection m={model({})} place="band" />));
    expect(text()).toContain('report.resultCollected {"name":"조각가자리"}');
    expect(text()).not.toContain("report.resultProgress");
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("오늘 아직 못 모았으면 진행 중", () => {
    const m = model({
      pts: 2,
      todayQ: {
        data: { constellation: sculptor, collected: false, streak: 0 },
      },
    });
    act(() => root.render(<ResultSection m={m} place="band" />));
    expect(text()).toContain(
      'report.resultProgress {"name":"조각가자리","lit":2,"goal":4}',
    );
  });

  it("지난날은 그날 하늘 기록(GROWN)으로 수집", () => {
    const m = model({
      isToday: false,
      grownEntry: { constellation: sculptor },
      todayQ: {
        data: { constellation: sculptor, collected: false, streak: 0 },
      },
    });
    act(() => root.render(<ResultSection m={m} place="band" />));
    expect(text()).toContain('report.resultCollected {"name":"조각가자리"}');
  });

  it("지난날 기록이 없으면 쉬어간 밤", () => {
    const m = model({ isToday: false });
    act(() => root.render(<ResultSection m={m} place="band" />));
    expect(text()).toContain("report.resultRest");
  });
});
