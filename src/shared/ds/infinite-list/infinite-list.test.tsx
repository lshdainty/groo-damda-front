// Infinite List 의 동작 — 모양 · 색은 scripts/check-ds-spec.mjs 가 크로미움에서 스펙 값과 맞춘다.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InfiniteListEnd } from "./infinite-list";
import { REACH_THRESHOLD } from "./infinite-list-variants";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;

// 받는 시점을 보려고 IntersectionObserver 를 붙잡는다 — 만든 관찰자마다 옵션과 콜백을 남긴다
type FakeEntry = { isIntersecting: boolean };
const observers: {
  options: IntersectionObserverInit | undefined;
  callback: (entries: FakeEntry[]) => void;
  observed: Element[];
  disconnected: boolean;
}[] = [];

class FakeIntersectionObserver {
  private record: (typeof observers)[number];
  constructor(
    callback: (entries: FakeEntry[]) => void,
    options?: IntersectionObserverInit,
  ) {
    this.record = { options, callback, observed: [], disconnected: false };
    observers.push(this.record);
  }
  observe(el: Element) {
    this.record.observed.push(el);
  }
  unobserve() {}
  disconnect() {
    this.record.disconnected = true;
  }
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  observers.length = 0;
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function render(node: ReactNode) {
  act(() => root.render(node));
  return container.firstElementChild as HTMLElement;
}
const slot = (name: string) =>
  container.querySelector<HTMLElement>(`[data-slot=${name}]`);
const reach = (isIntersecting: boolean) =>
  act(() => observers[observers.length - 1]!.callback([{ isIntersecting }]));

describe("InfiniteListEnd — 상태", () => {
  it("받는 중은 원 24 하나 — 글 · 다시 시도가 없다", () => {
    render(<InfiniteListEnd status="loading" />);
    expect(slot("infinite-list-end-progress")).not.toBeNull();
    expect(slot("infinite-list-end-message")!.textContent).toBe("");
    expect(slot("infinite-list-end-retry")).toBeNull();
    expect(slot("infinite-list-end-progress")!.getAttribute("aria-label")).toBe(
      "불러오는 중",
    );
  });

  it("원은 1초가 지나야 보인다 — 그 전에는 보이지 않게 그려 높이만 지킨다", () => {
    vi.useFakeTimers();
    render(<InfiniteListEnd status="loading" />);
    // 원은 SVG 라 className 이 문자열이 아니다 — class 속성으로 본다
    const progress = () =>
      slot("infinite-list-end-progress")!.getAttribute("class") ?? "";
    expect(progress()).toContain("invisible");
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(progress()).not.toContain("invisible");
  });

  it('못 불러옴은 "더 불러오지 못했어요." + 다시 시도 — 누르면 onRetry', () => {
    const onRetry = vi.fn();
    render(<InfiniteListEnd status="error" onRetry={onRetry} />);
    expect(slot("infinite-list-end-message")!.textContent).toBe(
      "더 불러오지 못했어요.",
    );
    expect(slot("infinite-list-end-message")!.getAttribute("role")).toBe(
      "status",
    );
    const retry = slot("infinite-list-end-retry") as HTMLButtonElement;
    expect(retry.textContent).toBe("다시 시도");
    // Button neutralWeak small · 글 아래 12
    expect(retry.className).toContain("mt-x3");
    act(() => retry.click());
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(slot("infinite-list-end-progress")).toBeNull();
  });

  it('끝은 기본 "모두 봤어요." — 목록마다 endText 로 바꾼다', () => {
    render(<InfiniteListEnd status="end" />);
    expect(slot("infinite-list-end-message")!.textContent).toBe("모두 봤어요.");
    render(<InfiniteListEnd status="end" endText="카드를 모두 봤어요." />);
    expect(slot("infinite-list-end-message")!.textContent).toBe(
      "카드를 모두 봤어요.",
    );
    expect(slot("infinite-list-end-retry")).toBeNull();
  });

  it("목록 마지막 줄 아래 24 · 가운데 · 글 색은 못 불러옴 muted · 끝 subtle", () => {
    const el = render(<InfiniteListEnd status="error" />);
    expect(el.className).toContain("py-x6");
    expect(el.className).toContain("justify-center");
    expect(el.querySelector("p")!.className).toContain("text-fg-neutral-muted");
    render(<InfiniteListEnd status="end" />);
    expect(container.querySelector("p")!.className).toContain(
      "text-fg-neutral-subtle",
    );
    expect(container.querySelector("p")!.className).toContain("text-t4");
  });

  it("ref · className · 속성을 넘긴다", () => {
    const ref = { current: null as HTMLDivElement | null };
    render(
      <InfiniteListEnd
        ref={ref}
        status="end"
        className="mb-x4"
        data-testid="x"
      />,
    );
    expect(ref.current).toBe(container.firstElementChild);
    expect(ref.current!.className).toContain("mb-x4");
    expect(ref.current!.dataset.testid).toBe("x");
    expect(ref.current!.dataset.status).toBe("end");
  });
});

describe("InfiniteListEnd — 연결 없음 · 다시 받는 중 · 양옆 여백(groo-design#342)", () => {
  it('offline 이면 같은 글 상자에 한 문장을 잇는다 — "더 불러오지 못했어요. 인터넷 연결을 확인해주세요."', () => {
    render(<InfiniteListEnd status="error" offline />);
    const p = slot("infinite-list-end-message")!.querySelector("p")!;
    expect(p.textContent).toBe(
      "더 불러오지 못했어요. 인터넷 연결을 확인해주세요.",
    );
    // 같은 t4 · 400 · muted 글 하나 — 가운데 맞춤으로 줄을 바꾼다
    expect(
      slot("infinite-list-end-message")!.querySelectorAll("p"),
    ).toHaveLength(1);
    expect(p.className).toContain("text-t4");
    expect(p.className).toContain("text-fg-neutral-muted");
    expect(slot("infinite-list-end-message")!.className).toContain(
      "text-center",
    );
    expect(slot("infinite-list-end-retry")!.textContent).toBe("다시 시도");
  });

  it("offline 이 아니면 지금 글 그대로 — end · loading 에는 offline 이 뜻이 없다", () => {
    render(<InfiniteListEnd status="error" offline={false} />);
    expect(slot("infinite-list-end-message")!.textContent).toBe(
      "더 불러오지 못했어요.",
    );
    render(<InfiniteListEnd status="end" offline />);
    expect(slot("infinite-list-end-message")!.textContent).toBe("모두 봤어요.");
  });

  it("retrying 이면 글 · 버튼을 그대로 두고 버튼에 로딩 — 원은 없다, 누름은 먹는다", () => {
    const onRetry = vi.fn();
    render(
      <InfiniteListEnd status="error" offline retrying onRetry={onRetry} />,
    );
    expect(slot("infinite-list-end-message")!.textContent).toBe(
      "더 불러오지 못했어요. 인터넷 연결을 확인해주세요.",
    );
    const retry = slot("infinite-list-end-retry") as HTMLButtonElement;
    expect(retry.getAttribute("aria-busy")).toBe("true");
    expect(slot("infinite-list-end-progress")).toBeNull();
    act(() => retry.click());
    expect(onRetry).not.toHaveBeenCalled();
    render(<InfiniteListEnd status="error" onRetry={onRetry} />);
    expect(slot("infinite-list-end-retry")!.getAttribute("aria-busy")).toBe(
      null,
    );
  });

  it("양옆 global-gutter 는 모든 상태에 걸린다", () => {
    for (const status of ["loading", "error", "end"] as const) {
      const el = render(<InfiniteListEnd status={status} />);
      expect(el.className, status).toContain("px-global-gutter");
      expect(el.className, status).toContain("py-x6");
    }
  });
});

describe("InfiniteListEnd — 받는 시점(300)", () => {
  it("화면 아래 끝에서 300 안으로 오면 한 번 부른다 — 받는 동안 거듭 부르지 않는다", () => {
    const onReachEnd = vi.fn();
    render(<InfiniteListEnd status="loading" onReachEnd={onReachEnd} />);
    expect(observers).toHaveLength(1);
    expect(observers[0]!.options?.rootMargin).toBe(
      `0px 0px ${REACH_THRESHOLD}px 0px`,
    );
    expect(REACH_THRESHOLD).toBe(300);
    reach(true);
    expect(onReachEnd).toHaveBeenCalledTimes(1);
    reach(true);
    expect(onReachEnd).toHaveBeenCalledTimes(1);
    // 300 밖으로 나갔다 오면 다시 부른다
    reach(false);
    reach(true);
    expect(onReachEnd).toHaveBeenCalledTimes(2);
  });

  it("받는 중이 아니면(못 불러옴 · 끝) 관찰하지 않는다", () => {
    const onReachEnd = vi.fn();
    render(<InfiniteListEnd status="error" onReachEnd={onReachEnd} />);
    expect(observers).toHaveLength(0);
    render(<InfiniteListEnd status="end" onReachEnd={onReachEnd} />);
    expect(observers).toHaveLength(0);
    expect(onReachEnd).not.toHaveBeenCalled();
  });

  it("다시 시도가 끝나 돌아온 loading(줄이 붙었다 — 받는 동안은 error · retrying)은 바로 무장한다", () => {
    const onReachEnd = vi.fn();
    render(<InfiniteListEnd status="error" onReachEnd={onReachEnd} />);
    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          "[data-slot=infinite-list-end-retry]",
        )!
        .click(),
    );
    render(<InfiniteListEnd status="error" retrying onReachEnd={onReachEnd} />);
    expect(observers, "받는 동안은 관찰하지 않는다").toHaveLength(0);
    render(<InfiniteListEnd status="loading" onReachEnd={onReachEnd} />);
    reach(true);
    expect(onReachEnd).toHaveBeenCalledTimes(1);
  });

  it("누르지 않고 돌아온 loading(망 복귀 뒤 다시 받기)은 바로 다음 쪽을 부른다 — 목록 끝이 원에 멈추지 않게", () => {
    const onReachEnd = vi.fn();
    render(<InfiniteListEnd status="error" onReachEnd={onReachEnd} />);
    render(<InfiniteListEnd status="loading" onReachEnd={onReachEnd} />);
    reach(true);
    expect(onReachEnd).toHaveBeenCalledTimes(1);
  });

  it("상태가 바뀌거나 사라지면 관찰을 끊는다", () => {
    render(<InfiniteListEnd status="loading" />);
    const first = observers[0]!;
    render(<InfiniteListEnd status="end" />);
    expect(first.disconnected).toBe(true);
  });
});

describe("InfiniteListEnd — [다시 시도] 의 초점", () => {
  type Props = Partial<Parameters<typeof InfiniteListEnd>[0]>;
  const show = (
    rows: string[],
    props: Props,
    { press = true }: { press?: boolean } = {},
  ) =>
    render(
      <main tabIndex={-1}>
        <h2 id="list-title">카드 3개</h2>
        <button type="button">다른 곳</button>
        <ul aria-labelledby="list-title">
          {rows.map((name) => (
            <li key={name}>
              {press ? <button type="button">{name}</button> : name}
            </li>
          ))}
        </ul>
        <InfiniteListEnd status="loading" {...props} />
      </main>,
    );
  const focused = () => document.activeElement?.textContent;
  const focusRetry = () => act(() => slot("infinite-list-end-retry")!.focus());

  it("다시 받는 동안 · 또 실패한 때는 그 단추에 그대로 있다", () => {
    show(["가", "나"], { status: "error" });
    focusRetry();
    const retry = slot("infinite-list-end-retry");
    show(["가", "나"], { status: "error", retrying: true });
    expect(document.activeElement).toBe(retry);
    show(["가", "나"], { status: "error" });
    expect(document.activeElement).toBe(retry);
  });

  it("받으면 새로 받은 첫 줄로 옮긴다", () => {
    show(["가", "나"], { status: "error" });
    focusRetry();
    show(["가", "나", "다", "라"], { status: "loading" });
    expect(focused()).toBe("다");
  });

  it("새 줄 없이 끝났으면 받아 둔 마지막 줄이다", () => {
    show(["가", "나"], { status: "error" });
    focusRetry();
    show(["가", "나"], { status: "end", endText: "모두 봤어요." });
    expect(focused()).toBe("나");
  });

  it("줄이 초점을 받지 않는 목록이면 목록의 제목이다", () => {
    show(["가", "나"], { status: "error" }, { press: false });
    focusRetry();
    show(["가", "나", "다"], { status: "end" }, { press: false });
    expect(document.activeElement?.id).toBe("list-title");
  });

  it("그사이 초점이 다른 곳으로 갔으면 옮기지 않는다", () => {
    show(["가", "나"], { status: "error" });
    focusRetry();
    show(["가", "나"], { status: "error", retrying: true });
    const other = container.querySelector("button")!;
    act(() => other.focus());
    show(["가", "나", "다"], { status: "loading" });
    expect(document.activeElement).toBe(other);
  });
});
