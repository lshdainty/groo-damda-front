// Scroll Auto Hide 의 동작 — sticky · top · 바탕 · 겹침은 scripts/check-ds-spec.mjs 가 크로미움에서 스펙 값과 맞춘다.
// 위치(1:1 · 50% 스냅 · 맨 위 근처 · 모션 줄이기 · 초점)는 jsdom 에 레이아웃이 없어 영역 · 상자의 크기 · 스크롤 위치를 흉내 내 본다.
import { act, createRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ScrollAutoHide } from "./scroll-auto-hide";
import { SCROLL_AUTO_HIDE_SYNC_EVENT } from "./use-scroll-auto-hide";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;
let resize: () => void;
let reduced: boolean;
let mediaListener: (() => void) | undefined;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  reduced = false;
  mediaListener = undefined;
  resize = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(cb: () => void) {
        resize = cb;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation(() => ({
      get matches() {
        return reduced;
      },
      addEventListener: (_: string, cb: () => void) => {
        mediaListener = cb;
      },
      removeEventListener() {},
    })),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const HEIGHT = 100;

// 상자 · 영역의 크기와 스크롤 위치를 흉내 낸다 — 영역 높이 100, 상자 높이 300, 내용 1000
function mount(
  children: ReactNode = <p>머리</p>,
  asChild = false,
  areaHeight = HEIGHT,
) {
  const ref = createRef<HTMLDivElement>();
  act(() =>
    root.render(
      <div ref={ref} data-box>
        {asChild ? (
          <ScrollAutoHide asChild scrollContainerRef={ref}>
            <header>{children}</header>
          </ScrollAutoHide>
        ) : (
          <ScrollAutoHide
            scrollContainerRef={ref}
            className="bg-bg-layer-default z-2"
          >
            {children}
          </ScrollAutoHide>
        )}
      </div>,
    ),
  );
  const box = ref.current!;
  const area = box.querySelector<HTMLElement>("[data-scroll-auto-hide]")!;
  let scrollTop = 0;
  Object.defineProperties(box, {
    scrollTop: {
      configurable: true,
      get: () => scrollTop,
      set: (v: number) => {
        scrollTop = v;
      },
    },
    scrollHeight: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 300 },
  });
  box.getBoundingClientRect = () => ({ top: 0, height: 300 }) as DOMRect;
  area.getBoundingClientRect = () =>
    ({ top: 0 - 0, height: areaHeight }) as DOMRect;
  act(() => resize());
  const scrollTo = (top: number) => {
    scrollTop = top;
    act(() => {
      box.dispatchEvent(new Event("scroll"));
    });
  };
  const translate = () =>
    Number(
      /translate3d\(0px, (-?[\d.]+)px/.exec(area.style.transform)?.[1] ?? 0,
    );
  return { box, area, scrollTo, translate };
}

describe("ScrollAutoHide — 구조", () => {
  it("sticky · top 0 으로 스크롤 상자 맨 위에 붙고 바탕 · 겹침은 쓰는 쪽이 className 으로 정한다", () => {
    const { area } = mount();
    expect(area.tagName).toBe("DIV");
    expect(area.getAttribute("data-slot")).toBe("scroll-auto-hide");
    expect(area.className.split(" ")).toEqual(
      expect.arrayContaining(["sticky", "top-0", "bg-bg-layer-default", "z-2"]),
    );
  });

  it("asChild — 자식 하나를 루트로 쓰고 자식의 data-slot 을 덮지 않는다", () => {
    const { area } = mount(<h1 data-slot="mine">머리</h1>, true);
    expect(area.tagName).toBe("HEADER");
    expect(area.getAttribute("data-slot")).toBeNull();
    expect(area.className.split(" ")).toContain("sticky");
  });

  it("숨겨도 aria-hidden · inert 를 걸지 않는다 — 숨는 영역은 그 안 내용의 역할 그대로(초점이 오면 드러나므로)", () => {
    const { area, scrollTo } = mount(<button type="button">소비 요약</button>);
    scrollTo(500);
    expect(area.hasAttribute("inert")).toBe(false);
    expect(area.getAttribute("aria-hidden")).toBeNull();
    expect(area.querySelector("button")!.tabIndex).toBe(0);
  });

  it("내려도 DOM 차례 · 높이를 바꾸지 않고 transform 만 쓴다", () => {
    const { area, scrollTo } = mount();
    scrollTo(60);
    expect(area.style.transform).toMatch(/^translate3d\(/);
    expect(area.style.height).toBe("");
    expect(area.style.maxHeight).toBe("");
  });
});

describe("ScrollAutoHide — 따라가기(1:1)", () => {
  it("아래로 내린 만큼 숨는다 — 영역 높이를 넘으면 더는 숨지 않는다", () => {
    const { scrollTo, translate } = mount();
    scrollTo(30);
    expect(translate()).toBe(-30);
    scrollTo(80);
    expect(translate()).toBe(-80);
    scrollTo(400);
    expect(translate()).toBe(-HEIGHT);
  });

  it("위로 올린 만큼 드러난다 — 맨 위에서는 다 보인다", () => {
    const { scrollTo, translate } = mount();
    scrollTo(400);
    expect(translate()).toBe(-HEIGHT);
    scrollTo(340);
    expect(translate()).toBe(-40);
    scrollTo(0);
    expect(translate()).toBe(0);
  });

  it("맨 위 근처에서는 스크롤한 거리보다 더 숨지 않는다", () => {
    const { scrollTo, translate } = mount();
    scrollTo(10);
    expect(translate()).toBe(-10);
  });
});

describe("ScrollAutoHide — 스크롤이 끝나면 50% 로 스냅(200ms · motion-ease-enter)", () => {
  // 400 까지 내려 다 숨긴 뒤 위로 올려 중간에서 멈춘다 — 맨 위 근처가 아니라 더 숨을 수 있는 자리다
  const stopAt = (
    api: ReturnType<typeof mount>,
    top: number,
    end = () => {
      act(() => {
        api.box.dispatchEvent(new Event("scrollend"));
      });
    },
  ) => {
    api.scrollTo(400);
    api.scrollTo(top);
    end();
  };

  it("절반 넘게 숨었으면 다 숨고, 전환은 transform 200ms 토큰이다", () => {
    const api = mount();
    stopAt(api, 360); // 60 숨음
    expect(api.translate()).toBe(-HEIGHT);
    expect(api.area.style.transition).toBe(
      "transform var(--motion-duration-d4) var(--motion-ease-enter)",
    );
  });

  it("절반 못 미치게 숨었으면 다 드러난다", () => {
    const api = mount();
    stopAt(api, 340); // 40 숨음
    expect(api.translate()).toBe(0);
  });

  it("딱 절반이면 드러난다(기준은 50% 이상 보이면 다 드러남)", () => {
    const api = mount();
    stopAt(api, 350); // 50 숨음
    expect(api.translate()).toBe(0);
  });

  it("scrollend 가 없는 브라우저는 마지막 스크롤 120ms 뒤에 스냅한다", () => {
    vi.useFakeTimers();
    // scrollend 가 없는 브라우저 — 타이머 경로(jsdom 은 onscrollend 를 null 로 가진다)
    Object.defineProperty(HTMLElement.prototype, "onscrollend", {
      configurable: true,
      value: undefined,
    });
    const { scrollTo, translate } = mount();
    scrollTo(400);
    scrollTo(360);
    act(() => {
      vi.advanceTimersByTime(119);
    });
    expect(translate()).toBe(-60);
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(translate()).toBe(-HEIGHT);
    Reflect.deleteProperty(HTMLElement.prototype, "onscrollend");
  });
});

// 머리가 스크롤 상자보다 길거나 같으면 스냅하지 않고 손을 뗀 자리에 둔다(groo-design #353) — 글자를 가장 크게 한 펼친 밤하늘처럼
// 다 드러내도 아래쪽이 상자 밖이라, 스냅하면 머리 아래쪽 단추에 멈출 수 없다. 상자 300
describe("ScrollAutoHide — 머리가 상자보다 길거나 같으면 스냅 없음", () => {
  const end = (box: HTMLElement) =>
    act(() => {
      box.dispatchEvent(new Event("scrollend"));
    });

  it.each([300, 420])(
    "머리 %i(상자 300 이상) — 절반 못 미치게 숨어도 · 넘게 숨어도 손을 뗀 자리 그대로",
    (h) => {
      const api = mount(undefined, false, h);
      api.scrollTo(600); // 닿는 가장 아래는 700(내용 1000 − 상자 300)
      api.scrollTo(600 - h / 4); // 1/4 드러남 — 스냅이면 다 숨는다
      end(api.box);
      expect(api.translate()).toBe(-h + h / 4);
      api.scrollTo(600 - (h * 3) / 4); // 3/4 드러남 — 스냅이면 다 드러난다
      end(api.box);
      expect(api.translate()).toBe(-h / 4);
    },
  );

  it("키보드로 스크롤한 뒤의 바로 스냅도 건너뛴다", () => {
    const api = mount(<button type="button">펼친 밤하늘</button>, false, 320);
    api.scrollTo(600); // 닿는 가장 아래는 700(내용 1000 − 상자 300)
    act(() => {
      api.area.dispatchEvent(
        new KeyboardEvent("keydown", { key: "PageUp", bubbles: true }),
      );
    });
    api.scrollTo(520); // 80 드러남
    end(api.box);
    expect(api.translate()).toBe(-240);
  });

  it("머리 299 — 상자에 들면 지금처럼 스냅한다(비교)", () => {
    const api = mount(undefined, false, 299);
    api.scrollTo(600); // 닿는 가장 아래는 700(내용 1000 − 상자 300)
    api.scrollTo(500); // 100 드러남 → 보이는 비 < 50%
    end(api.box);
    expect(api.translate()).toBe(-299);
  });
});

describe("ScrollAutoHide — 모션 줄이기 · 초점", () => {
  it("모션 줄이기면 자동 숨김을 끈다 — 내려도 머리가 늘 보인다", () => {
    reduced = true;
    const { scrollTo, translate, box } = mount();
    scrollTo(300);
    expect(translate()).toBe(0);
    act(() => {
      box.dispatchEvent(new Event("scrollend"));
    });
    expect(translate()).toBe(0);
  });

  it("숨은 뒤에 모션 줄이기를 켜면 바로 다 드러난다", () => {
    const { scrollTo, translate } = mount();
    scrollTo(300);
    expect(translate()).toBe(-HEIGHT);
    reduced = true;
    act(() => mediaListener?.());
    expect(translate()).toBe(0);
  });

  it("숨은 영역 안으로 초점이 오면 바로 다 드러낸다 — 보이지 않는 단추에 초점이 머물지 않는다", () => {
    const { area, scrollTo, translate } = mount(
      <button type="button">소비 요약</button>,
    );
    scrollTo(300);
    expect(translate()).toBe(-HEIGHT);
    act(() => area.querySelector("button")!.focus());
    expect(translate()).toBe(0);
    expect(area.style.transition).toBe("");
  });

  // 누름으로 온 초점은 드러내지 않는다 — 누르는 사이 머리가 움직이면 click 이 다른 것에 떨어진다(QA fix30 #884). 브라우저 차례:
  // mousedown → 초점 → mouseup → click(손가락도 뗀 뒤 같은 차례로 온다)
  it("눌러서 온 초점에는 머리가 움직이지 않고, 뗀 뒤 키보드로 온 초점은 다 드러낸다", () => {
    const { area, scrollTo, translate } = mount(
      <>
        <button type="button">관측 리포트</button>
        <button type="button">밤하늘</button>
      </>,
      false,
      420,
    );
    const [report, sky] = Array.from(area.querySelectorAll("button"));
    const mouse = (el: Element, type: string) =>
      act(() => {
        el.dispatchEvent(new MouseEvent(type, { bubbles: true }));
      });
    scrollTo(300);
    mouse(report!, "mousedown");
    act(() => report!.focus());
    expect(translate()).toBe(-300);
    mouse(report!, "mouseup");
    expect(translate()).toBe(-300);
    act(() => sky!.focus());
    expect(translate()).toBe(0);
  });

  it("누른 채 창 밖에서 떼 mouseup 이 안 와도, 키를 누르면 키보드 초점으로 본다", () => {
    const { area, scrollTo, translate } = mount(
      <button type="button">소비 요약</button>,
    );
    scrollTo(50);
    const button = area.querySelector("button")!;
    act(() => {
      button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
      );
      button.focus();
    });
    expect(translate()).toBe(0);
  });

  it("영역이 풀리면(unmount) 걸어 둔 transform 을 걷는다", () => {
    const { area, scrollTo } = mount();
    scrollTo(60);
    expect(area.style.transform).not.toBe("");
    act(() => root.unmount());
    expect(area.style.transform).toBe("");
    root = createRoot(container);
  });
});

describe("ScrollAutoHide — groo 확장(남는 부분 · 위 고정 줄)", () => {
  // 영역 높이 100 중 아래 40(윗변 60)이 남는 부분 · 위에 48 짜리 고정 줄이 따로 있어 sticky top 48
  function mountKeep({
    stickyTop = 0,
    areaHeight = HEIGHT,
    shellBottom,
  }: {
    stickyTop?: number;
    areaHeight?: number;
    /** 영역을 담은 껍데기의 아래 끝(스크롤 0 일 때의 자리) — 없으면 상자가 곧 껍데기다 */
    shellBottom?: number;
  } = {}) {
    const boxRef = createRef<HTMLDivElement>();
    const keepRef = createRef<HTMLDivElement>();
    const head = (
      <ScrollAutoHide
        scrollContainerRef={boxRef}
        keepRef={keepRef}
        style={{ top: stickyTop }}
      >
        <button type="button">소비 요약</button>
        <div ref={keepRef}>
          <button type="button">15</button>
        </div>
      </ScrollAutoHide>
    );
    act(() =>
      root.render(
        <div ref={boxRef}>
          {shellBottom === undefined ? (
            head
          ) : (
            <section style={{ borderWidth: 0 }}>{head}</section>
          )}
        </div>,
      ),
    );
    const box = boxRef.current!;
    const area = box.querySelector<HTMLElement>("[data-scroll-auto-hide]")!;
    const keep = keepRef.current!;
    let scrollTop = 0;
    Object.defineProperties(box, {
      scrollTop: {
        configurable: true,
        get: () => scrollTop,
        set: (v: number) => {
          scrollTop = v;
        },
      },
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 300 },
    });
    box.getBoundingClientRect = () => ({ top: 0, height: 300 }) as DOMRect;
    // 잴 때는 relative — 제자리(고정 줄 아래 stickyTop) + relative 로 밀린 top 만큼
    area.getBoundingClientRect = () =>
      ({ top: stickyTop + stickyTop, height: areaHeight }) as DOMRect;
    keep.getBoundingClientRect = () =>
      ({ top: stickyTop + stickyTop + 60, height: 40 }) as DOMRect;
    if (shellBottom !== undefined)
      box.querySelector("section")!.getBoundingClientRect = () =>
        ({ bottom: shellBottom - scrollTop }) as DOMRect;
    act(() => resize());
    const scrollTo = (top: number) => {
      scrollTop = top;
      act(() => {
        box.dispatchEvent(new Event("scroll"));
      });
    };
    const translate = () =>
      Number(
        /translate3d\(0px, (-?[\d.]+)px/.exec(area.style.transform)?.[1] ?? 0,
      );
    const end = () =>
      act(() => {
        box.dispatchEvent(new Event("scrollend"));
      });
    return { area, keep, scrollTo, translate, end };
  }

  it("keepRef — 남는 부분 안의 초점은 드러내지 않고(누르는 칸이 밀리지 않는다), 숨은 부분의 초점은 드러낸다", () => {
    const { area, keep, scrollTo, translate } = mountKeep();
    scrollTo(400);
    expect(translate()).toBe(-60);
    act(() => keep.querySelector("button")!.focus());
    expect(translate()).toBe(-60);
    act(() => area.querySelector("button")!.focus());
    expect(translate()).toBe(0);
  });

  it("keepRef — 남는 부분 위까지만 숨는다(주 달력은 남는다)", () => {
    const { scrollTo, translate } = mountKeep();
    scrollTo(30);
    expect(translate()).toBe(-30);
    scrollTo(400);
    expect(translate()).toBe(-60);
  });

  it("keepRef — 50% 스냅도 숨는 높이(60) 기준이다", () => {
    const { scrollTo, translate } = mountKeep();
    scrollTo(400);
    scrollTo(375); // 25 드러남 → 보이는 비 25/60 < 50%
    const box = container.firstElementChild!;
    act(() => {
      box.dispatchEvent(new Event("scrollend"));
    });
    expect(translate()).toBe(-60);
  });

  // 머리 전체 = 위에 붙은 줄(sticky top) + 영역 전체(남는 부분 포함) — 상자 300 과 견준다(groo-design #353)
  it("위에 붙은 줄까지 더해 상자보다 길거나 같으면 스냅 없음 — 48 + 260 ≥ 300", () => {
    const { scrollTo, translate, end } = mountKeep({
      stickyTop: 48,
      areaHeight: 260,
    });
    scrollTo(400);
    scrollTo(380); // 20 드러남 → 보이는 비 20/60 < 50% — 스냅이면 다 숨는다
    end();
    expect(translate()).toBe(-40);
  });

  it("위에 붙은 줄이 없으면 260 < 300 — 지금처럼 스냅한다(비교)", () => {
    const { scrollTo, translate, end } = mountKeep({ areaHeight: 260 });
    scrollTo(400);
    scrollTo(380);
    end();
    expect(translate()).toBe(-60);
  });

  // 껍데기가 끝나면 브라우저가 붙은 영역을 껍데기 끝까지 밀어 올린다 — 그 거리와 옮긴 거리를 더한 것이 숨는 높이를 넘으면 남는 부분까지 올라간다
  it("껍데기 끝에서 밀려 올라간 만큼 덜 옮긴다 — 남는 부분이 그 자리에 남는다", () => {
    // 영역 100(숨는 60 + 남는 40), 껍데기 끝 500 → 스크롤 400 부터 밀린다
    const { scrollTo, translate, end } = mountKeep({ shellBottom: 500 });
    scrollTo(400);
    expect(translate()).toBe(-60);
    scrollTo(430); // 30 밀림 + 30 옮김 = 60
    expect(translate()).toBe(-30);
    end();
    expect(translate()).toBe(-30);
    scrollTo(480); // 80 밀림 — 옮길 것이 남지 않는다
    expect(translate()).toBe(0);
  });

  it("밀린 자리에서 올리면 올린 만큼만 드러난다 — 밀림이 풀리는 거리를 두 번 세지 않는다", () => {
    const { scrollTo, translate } = mountKeep({ shellBottom: 500 });
    scrollTo(430);
    scrollTo(410); // 밀림 10 + 옮김 30 = 40 숨음(20 드러남)
    expect(translate()).toBe(-30);
    scrollTo(390); // 밀림 0 + 옮김 20
    expect(translate()).toBe(-20);
  });

  it("sticky top 이 있으면 붙는 순간부터 센다 — 위 고정 줄 아래에서 1:1", () => {
    const { scrollTo, translate } = mountKeep({ stickyTop: 48 });
    scrollTo(30);
    expect(translate()).toBe(-30);
    scrollTo(400);
    expect(translate()).toBe(-60);
  });
});

// 멈춘 뒤에도 레이아웃이 바뀌면 브라우저가 스크롤을 옮긴다(scroll anchoring) — 고른 날이 다른 주로 옮겨 가 주 달력의 칸이 3 커지면
// 스냅하는 사이 scroll 이 한 번 더 온다. 사람의 스크롤이 아니고 scrollend 도 다시 오지 않으므로, 스냅을 끊으면 머리가 반쯤 숨은 채 남는다
describe("ScrollAutoHide — 멈춘 뒤 레이아웃이 바뀌어 옮겨진 스크롤", () => {
  /** 내용이 by 만큼 길어지고 브라우저가 스크롤도 by 만큼 옮긴다. scroll 과 ResizeObserver 는 어느 쪽이 먼저여도 된다 */
  function mountGrow() {
    const m = mount();
    let content = 1000;
    Object.defineProperty(m.box, "scrollHeight", {
      configurable: true,
      get: () => content,
    });
    // 다시 잴 때 sticky 를 걷으므로 영역은 내용과 함께 올라가 있다
    m.area.getBoundingClientRect = () =>
      ({ top: -m.box.scrollTop, height: HEIGHT }) as DOMRect;
    const end = () =>
      act(() => {
        m.box.dispatchEvent(new Event("scrollend"));
      });
    const grow = (by: number, first: "scroll" | "resize") => {
      content += by;
      m.box.scrollTop += by;
      if (first === "resize") act(() => resize());
      m.scrollTo(m.box.scrollTop);
      if (first === "scroll") act(() => resize());
    };
    /** 스냅이 아직 at 까지 왔다 — jsdom 은 전환을 그리지 않는다 */
    const rendered = (at: number) => {
      const real = window.getComputedStyle.bind(window);
      const spy = vi
        .spyOn(window, "getComputedStyle")
        .mockImplementation((el, pseudo) => {
          const style = real(el, pseudo);
          return el === m.area
            ? new Proxy(style, {
                get: (t, k) =>
                  k === "transform"
                    ? `matrix(1, 0, 0, 1, 0, ${at})`
                    : Reflect.get(t, k),
              })
            : style;
        });
      return () => spy.mockRestore();
    };
    return {
      ...m,
      end,
      grow,
      rendered,
      lengthen: (by: number) => (content += by),
    };
  }

  it.each(["scroll", "resize"] as const)(
    "스냅하는 사이 옮겨져도 다 드러날 때까지 이어 간다(%s 먼저)",
    (first) => {
      const { scrollTo, translate, end, grow, rendered } = mountGrow();
      scrollTo(40);
      end();
      const restore = rendered(-30);
      grow(3, first);
      restore();
      expect(translate()).toBe(0);
    },
  );

  it.each(["scroll", "resize"] as const)(
    "스냅하는 사이 옮겨져도 다 숨을 때까지 이어 간다(%s 먼저)",
    (first) => {
      const { scrollTo, translate, end, grow, rendered } = mountGrow();
      scrollTo(300);
      scrollTo(260); // 40 드러남
      end();
      const restore = rendered(-80);
      grow(-3, first);
      restore();
      expect(translate()).toBe(-100);
    },
  );

  it.each(["scroll", "resize"] as const)(
    "스냅이 끝난 뒤 옮겨진 거리만큼 숨지 않는다(%s 먼저)",
    (first) => {
      const { scrollTo, translate, end, grow } = mountGrow();
      scrollTo(40);
      end();
      grow(3, first);
      expect(translate()).toBe(0);
    },
  );

  it("멈춘 사이 목록이 길어져도 그 다음 사람의 스크롤은 그대로 센다", () => {
    const { scrollTo, translate, end, lengthen } = mountGrow();
    scrollTo(40);
    end();
    lengthen(200);
    act(() => resize());
    scrollTo(70);
    expect(translate()).toBe(-30);
  });

  it("스크롤하는 사이 목록이 길어지면 스크롤을 그대로 따라간다", () => {
    const { scrollTo, translate, lengthen } = mountGrow();
    scrollTo(40);
    lengthen(200);
    scrollTo(70);
    act(() => resize());
    expect(translate()).toBe(-70);
  });

  it("스냅하는 사이 쓰는 쪽이 위치를 보정해도(sync) 이어 간다", () => {
    const { box, scrollTo, translate, end, rendered } = mountGrow();
    scrollTo(300);
    scrollTo(260);
    end();
    const restore = rendered(-80);
    box.scrollTop = 200;
    act(() => {
      box.dispatchEvent(new Event(SCROLL_AUTO_HIDE_SYNC_EVENT));
    });
    restore();
    expect(translate()).toBe(-100);
  });
});

describe("ScrollAutoHide — groo 확장(쓰는 쪽의 위치 보정)", () => {
  it("보정 뒤 sync 이벤트를 보내면 그 위치 이동을 사람의 스크롤로 세지 않는다 — 숨김 그대로", () => {
    const { box, scrollTo, translate } = mount();
    scrollTo(400);
    expect(translate()).toBe(-HEIGHT);
    // 쓰는 쪽이 268 위로 당긴다(펼친 달력을 접으며 목록 자리 지키기)
    box.scrollTop = 132;
    act(() => {
      box.dispatchEvent(new Event(SCROLL_AUTO_HIDE_SYNC_EVENT));
    });
    scrollTo(132);
    expect(translate()).toBe(-HEIGHT);
  });

  it("sync 없이 같은 이동이면 위로 올린 만큼 드러난다(비교)", () => {
    const { scrollTo, translate } = mount();
    scrollTo(400);
    scrollTo(132);
    expect(translate()).toBe(0);
  });
});
