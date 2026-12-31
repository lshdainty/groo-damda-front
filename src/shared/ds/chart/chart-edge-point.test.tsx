// 선 · 영역 차트의 첫 점 · 끝 점은 그리는 자리의 끝에 걸쳐 선다 — 바깥쪽 절반은 자리 밖이다. recharts 는 그리는 자리 안만 짚은
// 것으로 받아, 끝 점의 오른쪽 · 첫 점의 왼쪽을 누르면 툴팁이 뜨지 않고 떠 있던 것도 닫혔다(앱 선 차트와 같은 결함, 2027-01-01).
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Line,
  LineChart,
  XAxis,
} from "recharts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { Chart, ChartTooltip } from "./chart";
import { edgePoint } from "./chart-edge-point";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type Cb = (entries: unknown[]) => void;
let observers: { cb: Cb; el: Element }[] = [];
let container: HTMLDivElement;
let root: Root;
const realObserver = globalThis.ResizeObserver;

beforeEach(() => {
  observers = [];
  globalThis.ResizeObserver = class {
    cb: Cb;
    constructor(cb: Cb) {
      this.cb = cb;
    }
    observe(el: Element) {
      observers.push({ cb: this.cb, el });
    }
    unobserve() {}
    disconnect() {
      observers = observers.filter((o) => o.cb !== this.cb);
    }
  } as unknown as typeof ResizeObserver;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  globalThis.ResizeObserver = realObserver;
});

const data = ["첫", "둘", "셋", "끝"].map((d, i) => ({ d, v: i * 10 }));
const MARGIN = { top: 40, right: 40, bottom: 40, left: 40 };
// 상자 400 × 200, 여백 40, 축 숨김 — 그리는 자리는 x 40 ~ 360 · y 40 ~ 160
const PLOT = { left: 40, right: 360, top: 40, bottom: 160 };

const show = (chart: ReactNode) => {
  act(() =>
    root.render(
      <Chart label="추이" height={200}>
        {chart}
      </Chart>,
    ),
  );
  act(() => {
    for (const o of observers)
      if (o.el.classList.contains("recharts-responsive-container"))
        o.cb([{ target: o.el, contentRect: { width: 400, height: 200 } }]);
  });
};

/** 마우스를 옮긴다 — 폰의 누름도 브라우저가 같은 mousemove 를 보낸다 */
const moveTo = async (x: number, y = 100) => {
  const target = container.querySelector("svg.recharts-surface")!;
  await act(async () => {
    target.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
      }),
    );
    // 라이브러리는 다음 그림 때 짚은 자리를 옮긴다
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  });
};
const head = () =>
  container.querySelector("[data-slot=chart-tooltip-head]")?.textContent ??
  null;

const shapes = {
  선: (
    <LineChart data={data} margin={MARGIN}>
      <XAxis dataKey="d" hide />
      <ChartTooltip />
      <Line dataKey="v" name="값" stroke="red" />
    </LineChart>
  ),
  영역: (
    <AreaChart data={data} margin={MARGIN}>
      <XAxis dataKey="d" hide />
      <ChartTooltip />
      <Area dataKey="v" name="값" stroke="red" />
    </AreaChart>
  ),
};

describe("끝에 걸친 점의 바깥쪽", () => {
  for (const [name, chart] of Object.entries(shapes)) {
    it(`${name} 차트 — 첫 점의 왼쪽 · 끝 점의 오른쪽 · 바닥 점의 아래쪽을 짚어도 그 점이다`, async () => {
      show(chart);
      const missed: string[] = [];
      for (const [where, x, y, want] of [
        ["끝 점 가운데", PLOT.right, 100, "끝"],
        ["끝 점 오른쪽 2", PLOT.right + 2, 100, "끝"],
        ["끝 점 오른쪽 20", PLOT.right + 20, 100, "끝"],
        ["첫 점 왼쪽 2", PLOT.left - 2, 100, "첫"],
        ["첫 점 왼쪽 20", PLOT.left - 20, 100, "첫"],
        ["바닥 점 아래 3", PLOT.left, PLOT.bottom + 3, "첫"],
      ] as const) {
        // 가운데를 먼저 짚어 둔다 — 떠 있던 것이 닫히지 않고 옮겨 간다
        await moveTo(PLOT.left + 110);
        expect(head()).toBe("둘");
        await moveTo(x, y);
        if (head() !== want) missed.push(where);
      }
      expect(missed).toEqual([]);
    });
  }

  it("더 멀리 벗어나면 전처럼 닫힌다", async () => {
    show(shapes.선);
    await moveTo(PLOT.right + 2);
    expect(head()).toBe("끝");
    await moveTo(PLOT.right + 30);
    expect(head()).toBeNull();
  });

  it("막대 차트는 그대로다 — 칸 전체가 그리는 자리 안이다", async () => {
    show(
      <BarChart data={data} margin={MARGIN}>
        <XAxis dataKey="d" hide />
        <ChartTooltip />
        <Bar dataKey="v" name="값" fill="red" />
      </BarChart>,
    );
    await moveTo(PLOT.right - 2);
    expect(head()).toBe("끝");
    await moveTo(PLOT.right + 2);
    expect(head()).toBeNull();
  });
});

describe("edgePoint — 상자가 소수 자리에 서도 정수 좌표로 자리 안에 든다", () => {
  const wrapper = {
    offsetWidth: 330,
    offsetHeight: 140,
    getBoundingClientRect: () => ({
      left: 24.5,
      top: 10.5,
      width: 330,
      height: 140,
    }),
  } as unknown as HTMLElement;
  const plot = { x: 40.4, y: 8, width: 269.3, height: 100 };

  it("왼쪽 · 오른쪽 · 아래 — 라이브러리의 셈(반올림)으로 자리 안이다", () => {
    const at = (clientX: number, clientY: number) =>
      edgePoint({ clientX, clientY }, wrapper, plot)!;
    const lib = (client: number, start: number) => Math.round(client - start);
    expect(lib(at(50, 60).clientX, 24.5)).toBeGreaterThanOrEqual(plot.x);
    expect(lib(at(345, 60).clientX, 24.5)).toBeLessThanOrEqual(
      plot.x + plot.width,
    );
    expect(lib(at(200, 125).clientY, 10.5)).toBeLessThanOrEqual(108);
    // 넘지 않은 쪽 좌표는 손대지 않는다
    expect(at(200, 125).clientX).toBe(200);
  });

  it("자리 안 · 둘레 22 밖은 그대로 둔다", () => {
    expect(edgePoint({ clientX: 200, clientY: 60 }, wrapper, plot)).toBeNull();
    expect(edgePoint({ clientX: 200, clientY: 145 }, wrapper, plot)).toBeNull();
  });
});
