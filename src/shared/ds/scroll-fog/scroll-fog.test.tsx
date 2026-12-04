// Scroll Fog 의 동작 — 넘침 · 안쪽 여백 · 스크롤 여유는 scripts/check-ds-spec.mjs 가 크로미움에서 스펙 값과 맞춘다.
// jsdom 은 토큰 CSS 를 읽지 않으므로 감싸개에 토큰(--gradient-fade-mask)을 둔다 — 화면에서는 groo-tokens.css 가 준다.
import {
  act,
  createRef,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";

import { ScrollFog } from "./scroll-fog";
import { useScrollFog, type ScrollFogUse } from "./use-scroll-fog";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const TOKEN = "linear-gradient(#00000000 0%, #00000080 50%, #000000ff 100%)";

let container: HTMLDivElement;
let root: Root;
let warn: MockInstance<typeof console.warn>;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

// 토큰을 둔 감싸개 안에 그린다 — 돌려주는 것은 감싸개의 첫 요소
function render(node: ReactNode, token: string | null = TOKEN) {
  const style = token
    ? ({ "--gradient-fade-mask": token } as CSSProperties)
    : undefined;
  act(() => root.render(<div style={style}>{node}</div>));
  return container.firstElementChild!.firstElementChild as HTMLElement;
}

const mask = (el: HTMLElement, p: string) => el.style.getPropertyValue(p);
const content = (el: HTMLElement) =>
  el.querySelector<HTMLElement>("[data-slot=scroll-fog-content]")!;

describe("ScrollFog", () => {
  it("box(기본) — 스크롤 상자에 위 · 아래 흐림을 건다, 안쪽 여백 · 스크롤 여유 20", () => {
    const el = render(<ScrollFog>내용</ScrollFog>);
    expect(el.dataset.slot).toBe("scroll-fog");
    expect(el.dataset.use).toBe("box");
    expect(el.dataset.fogAxis).toBe("y");
    expect(el.className).toContain("overflow-y-auto");
    expect(el.className).toContain("scroll-py-[20px]");

    // 흐린 쪽마다 상자 전체 크기의 층 하나(방향을 붙인 토큰) — 단계는 그 쪽 깊이(20)의 몫이라 깊이 안에서 불투명에 닿는다
    const image = mask(el, "mask-image");
    expect(image).toContain("to bottom");
    expect(image).toContain("to top");
    expect(image).toContain("#000000ff calc(20px * 1)");
    expect(image).not.toContain("linear-gradient(#000, #000)");
    expect(mask(el, "mask-size")).toBe("100% 100%, 100% 100%");
    expect(mask(el, "mask-position")).toBe("0 0, 0 0");
    expect(mask(el, "mask-repeat")).toBe("no-repeat");
    // 두 층은 곱한다 — 상자가 두 깊이의 합보다 낮아도 두 흐림이 더해지지 않는다(2026-10-08 이전엔 이어 붙여 더해졌다)
    expect(mask(el, "mask-composite")).toBe("intersect");
    expect(mask(el, "-webkit-mask-composite")).toBe("source-in");
    // 사파리 — 접두어 속성도 같은 값
    expect(mask(el, "-webkit-mask-image")).toBe(image);

    // 안쪽 여백은 감싸개에 — 내용과 함께 스크롤되어 흐림 아래에 깔린다
    expect(content(el).textContent).toBe("내용");
    expect(content(el).className).toContain("py-[20px]");
  });

  it("overlayBody · page — 위 20 · 아래 80, 안쪽 여백 · 스크롤 여유도 같게", () => {
    for (const use of ["overlayBody", "page"] as const) {
      const el = render(<ScrollFog use={use}>내용</ScrollFog>);
      expect(el.dataset.use).toBe(use);
      expect(el.dataset.fogAxis).toBe("y");
      // 위는 깊이 20 · 아래는 깊이 80 — 단계가 그 쪽 깊이의 몫이다
      const image = mask(el, "mask-image");
      expect(image).toContain("#000000ff calc(20px * 1)");
      expect(image).toContain("#000000ff calc(80px * 1)");
      expect(el.className).toContain("scroll-pt-[20px]");
      expect(el.className).toContain("scroll-pb-[80px]");
      expect(content(el).className).toContain("pt-[20px]");
      expect(content(el).className).toContain("pb-[80px]");
    }
  });

  it("fog={false} — 같은 상자 · 안쪽 여백 · 스크롤 여유로 스크롤만 하고 흐림은 걸지 않는다, 켜면 그 상자에 건다", () => {
    // 검색 결과 자리는 결과가 있을 때만 흐린다 — 0건 · 실패 안내는 같은 자리에서 흐림 없이(searchable-list.md "끝 흐림은 결과에만")
    const el = render(
      <ScrollFog use="overlayBody" fog={false}>
        안내
      </ScrollFog>,
    );
    expect(el.dataset.use).toBe("overlayBody");
    expect(el.dataset.fog).toBe("off");
    // 흐림만 걷는다 — 축은 남긴다(여백 · 스크롤 여유가 축을 따른다)
    expect(el.dataset.fogAxis).toBe("y");
    for (const p of ["mask-image", "-webkit-mask-image", "mask-composite"])
      expect(mask(el, p)).toBe("");
    expect(el.className).toContain("overflow-y-auto");
    expect(el.className).toContain("scroll-pt-[20px]");
    expect(el.className).toContain("scroll-pb-[80px]");
    expect(content(el).className).toContain("pt-[20px]");
    expect(content(el).className).toContain("pb-[80px]");

    // 켜면 같은 상자(바꿔 끼우지 않는다)에 흐림이 걸리고, 다시 끄면 걷힌다
    const on = render(
      <ScrollFog use="overlayBody" fog>
        결과
      </ScrollFog>,
    );
    expect(on).toBe(el);
    expect(on.dataset.fog).toBeUndefined();
    expect(mask(on, "mask-image")).toContain("#000000ff calc(80px * 1)");
    render(
      <ScrollFog use="overlayBody" fog={false}>
        안내
      </ScrollFog>,
    );
    expect(mask(el, "mask-image")).toBe("");
    expect(mask(el, "-webkit-mask-image")).toBe("");
    expect(el.dataset.fogAxis).toBe("y");
  });

  it("fog={false} — 가로 box 는 끄고 켜도 축(x)이 그대로라 좌우 여백 · 스크롤 여유가 세로로 바뀌지 않는다", () => {
    // jsdom 은 클래스의 CSS 를 모른다 — 같은 넘침을 style 로도 준다
    const sideways = (fog: boolean) => (
      <ScrollFog
        fog={fog}
        className="overflow-x-auto overflow-y-hidden"
        style={{ overflowX: "auto", overflowY: "hidden" }}
      >
        카드
      </ScrollFog>
    );
    const el = render(sideways(false));
    expect(el.dataset.fog).toBe("off");
    expect(el.dataset.fogAxis).toBe("x");
    expect(mask(el, "mask-image")).toBe("");
    // 좌우 여백 · 스크롤 여유는 축(data-fog-axis=x)을 따른다
    expect(el.className).toContain("data-[fog-axis=x]:scroll-px-[20px]");
    expect(content(el).className).toContain(
      "group-data-[fog-axis=x]/scroll-fog:px-[20px]",
    );

    // 켜면 같은 상자에 좌우 흐림, 다시 꺼도 축은 x 그대로
    expect(render(sideways(true))).toBe(el);
    expect(el.dataset.fogAxis).toBe("x");
    expect(mask(el, "mask-image")).toContain("to right");
    render(sideways(false));
    expect(el.dataset.fogAxis).toBe("x");
    expect(mask(el, "mask-image")).toBe("");
    expect(mask(el, "mask-composite")).toBe("");
  });

  it("row — 좌우 흐림, 여백 · 스크롤 여유는 화면 여백 24, 스크롤바는 숨긴다", () => {
    const el = render(<ScrollFog use="row">칩</ScrollFog>);
    expect(el.dataset.fogAxis).toBe("x");
    const image = mask(el, "mask-image");
    expect(image).toContain("to right");
    expect(image).toContain("to left");
    expect(mask(el, "mask-position")).toBe("0 0, 0 0");
    for (const cls of [
      "overflow-x-auto",
      "overflow-y-hidden",
      "scroll-px-global-gutter",
      "[scrollbar-width:none]",
    ]) {
      expect(el.className).toContain(cls);
    }
    // 내용 폭만큼 넓어져 끝 여백이 내용 끝에 붙는다
    for (const cls of ["w-max", "min-w-full", "px-global-gutter"]) {
      expect(content(el).className).toContain(cls);
    }
  });

  it("box 는 상자의 넘침으로 축을 정한다 — 가로로만 스크롤하면 좌우, className 이 바뀌면 다시 정한다", () => {
    let el = render(<ScrollFog>카드</ScrollFog>);
    expect(el.dataset.fogAxis).toBe("y");
    // jsdom 은 클래스의 CSS 를 모른다 — 같은 넘침을 style 로도 준다
    el = render(
      <ScrollFog
        className="overflow-x-auto overflow-y-hidden"
        style={{ overflowX: "auto", overflowY: "hidden" }}
      >
        카드
      </ScrollFog>,
    );
    expect(el.dataset.fogAxis).toBe("x");
    expect(mask(el, "mask-image")).toContain("to right");
    // 부르는 쪽의 넘침이 box 의 세로 넘침을 덮는다
    expect(el.className).not.toContain("overflow-y-auto");
    expect(content(el).className).toContain(
      "group-data-[fog-axis=x]/scroll-fog:px-[20px]",
    );
  });

  it("ref 를 넘기고 div 속성을 그대로 받는다 — 키보드로 스크롤할 상자에 tabIndex · 이름", () => {
    const ref = createRef<HTMLDivElement>();
    const el = render(
      <ScrollFog ref={ref} tabIndex={0} aria-label="이용 약관">
        약관
      </ScrollFog>,
    );
    expect(ref.current).toBe(el);
    expect(el.tabIndex).toBe(0);
    expect(el.getAttribute("aria-label")).toBe("이용 약관");
    // 이름을 받으면 role="region" 을 스스로 붙인다 — 역할 없는 div 의 이름은 무시된다(03E-018)
    expect(el.getAttribute("role")).toBe("region");
  });

  it("이름이 없으면 역할도 없다(흐림은 장식), 역할을 직접 주면 그것이 이긴다", () => {
    expect(render(<ScrollFog>약관</ScrollFog>).hasAttribute("role")).toBe(
      false,
    );
    expect(
      render(
        <ScrollFog aria-labelledby="h" role="group">
          약관
        </ScrollFog>,
      ).getAttribute("role"),
    ).toBe("group");
    expect(
      render(<ScrollFog aria-labelledby="h">약관</ScrollFog>).getAttribute(
        "role",
      ),
    ).toBe("region");
  });

  it("토큰이 없으면 흐리지 않는다 — 축은 남겨 여백 · 스크롤 여유는 그대로", () => {
    const el = render(<ScrollFog>내용</ScrollFog>, null);
    expect(el.dataset.fogAxis).toBe("y");
    expect(mask(el, "mask-image")).toBe("");
  });

  it("개발 중 — 토큰이 없으면 한 번만 알린다", async () => {
    // 한 번만 알리는 표시는 모듈에 남으므로 새로 불러온 모듈로 본다
    vi.resetModules();
    const fresh = await import("./scroll-fog");
    render(
      <>
        <fresh.ScrollFog>가</fresh.ScrollFog>
        <fresh.ScrollFog>나</fresh.ScrollFog>
      </>,
      null,
    );
    const missing = warn.mock.calls.filter(([m]) =>
      String(m).includes("--gradient-fade-mask"),
    );
    expect(missing).toHaveLength(1);
  });
});

describe("useScrollFog", () => {
  const Body = ({ use, fog }: { use: ScrollFogUse | null; fog?: boolean }) => {
    const ref = useRef<HTMLDivElement>(null);
    useScrollFog(ref, use, { fog });
    return <div ref={ref} />;
  };

  it("다른 부품의 스크롤 상자에 같은 흐림을 걸고, 끄면(null) 걷는다", () => {
    const el = render(<Body use="overlayBody" />);
    expect(el.dataset.fogAxis).toBe("y");
    expect(mask(el, "mask-image")).toContain("calc(80px * 1)");
    expect(mask(el, "mask-composite")).toBe("intersect");

    render(<Body use={null} />);
    expect(el.hasAttribute("data-fog-axis")).toBe(false);
    expect(mask(el, "mask-image")).toBe("");
    expect(mask(el, "-webkit-mask-image")).toBe("");
    expect(mask(el, "mask-position")).toBe("");
    // 합성 방식도 함께 걷는다
    expect(mask(el, "mask-composite")).toBe("");
    expect(mask(el, "-webkit-mask-composite")).toBe("");
  });

  it("{ fog: false } — 흐림 자리이되 지금은 걸지 않는다: 마스크만 걷고 축은 남긴다, 켜면 같은 상자에 다시 건다", () => {
    const el = render(<Body use="overlayBody" fog={false} />);
    expect(el.dataset.fogAxis).toBe("y");
    expect(mask(el, "mask-image")).toBe("");
    expect(mask(el, "mask-composite")).toBe("");

    render(<Body use="overlayBody" fog />);
    expect(el.dataset.fogAxis).toBe("y");
    expect(mask(el, "mask-image")).toContain("calc(80px * 1)");

    render(<Body use="overlayBody" fog={false} />);
    expect(el.dataset.fogAxis).toBe("y");
    expect(mask(el, "mask-image")).toBe("");
    expect(mask(el, "-webkit-mask-image")).toBe("");
  });
});
