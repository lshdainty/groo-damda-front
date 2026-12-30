// Result Section 의 동작 — 모양 · 색은 scripts/check-ds-spec.mjs 가 크로미움에서 스펙 값과 맞춘다.
import { act, createRef, type ReactNode, type SVGProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";

import { Dialog, DialogBody, DialogContent } from "@/shared/ds/dialog";
import { ResultSection } from "./result-section";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function render(node: ReactNode) {
  act(() => root.render(node));
  return container.firstElementChild as HTMLElement;
}

// 한 프레임 넘긴다 — 처음 한 프레임은 내용을 감춘다
const nextFrame = () => act(() => vi.advanceTimersByTime(20));

const slot = (name: string) =>
  container.querySelector<HTMLElement>(`[data-slot=${name}]`);

// 받은 속성(data-testid 등)을 펼친다 — 버튼 앞 아이콘을 다른 이름으로 구별해 잰다
const Receipt = (props: SVGProps<SVGSVGElement>) => (
  <svg data-testid="receipt" {...props} />
);

describe("ResultSection", () => {
  it("기본은 empty · large — role=status 묶음, 제목은 h2", () => {
    const box = render(
      <ResultSection icon={<Receipt />} title="이번 달 거래가 없어요" />,
    );
    expect(box.getAttribute("role")).toBe("status");
    expect(box.dataset.kind).toBe("empty");
    expect(box.dataset.size).toBe("large");
    const title = slot("result-section-title")!;
    expect(title.tagName).toBe("H2");
    expect(title.textContent).toBe("이번 달 거래가 없어요");
  });

  it("띄어 쓰지 않은 긴 제목도 자리 안에서 줄을 바꾼다 — overflow-wrap:anywhere(break-word 는 가운데 정렬 묶음에서 좌우로 넘친다)", () => {
    // jsdom 은 줄을 나누지 않는다 — 넘치지 않는 것은 크로미움 캡처로 본다(QA web1204c · 64자 · 폭 411)
    render(
      <ResultSection
        size="medium"
        icon={<Receipt />}
        title={`'${"a".repeat(64)}'`}
      />,
    );
    const title = slot("result-section-title")!;
    expect(title.className).toContain("[overflow-wrap:anywhere]");
    expect(title.className).not.toContain("[overflow-wrap:break-word]");
  });

  it("처음 한 프레임은 내용을 감췄다가 보인다 — status 에 나중에 들어온 내용이어야 읽힌다", () => {
    const box = render(
      <ResultSection icon={<Receipt />} title="이번 달 거래가 없어요" />,
    );
    expect(box.className).toContain("[&>*]:invisible");
    nextFrame();
    expect(box.className).not.toContain("[&>*]:invisible");
  });

  it("제목 태그는 as 로 그 화면의 제목 단계에 맞춘다", () => {
    render(
      <ResultSection
        as="h1"
        icon={<Receipt />}
        title="페이지를 찾을 수 없어요"
      />,
    );
    expect(slot("result-section-title")!.tagName).toBe("H1");
  });

  it("아이콘은 장식 — empty 는 준 아이콘, failure · done 은 주지 않으면 느낌표 · 체크", () => {
    render(<ResultSection icon={<Receipt />} title="비어 있어요" />);
    const asset = slot("result-section-asset")!;
    expect(asset.getAttribute("aria-hidden")).toBe("true");
    expect(asset.querySelector("[data-testid=receipt]")).not.toBeNull();
    expect(asset.className).toContain("text-fg-neutral-subtle");

    act(() =>
      root.render(<ResultSection kind="failure" title="불러오지 못했어요" />),
    );
    expect(slot("result-section-asset")!.className).toContain(
      "text-fg-critical",
    );
    expect(
      slot("result-section-asset")!.querySelector("svg")!.getAttribute("class"),
    ).toContain("circle-alert");

    act(() => root.render(<ResultSection kind="done" title="가져왔어요" />));
    expect(slot("result-section-asset")!.className).toContain(
      "text-fg-positive",
    );
    expect(
      slot("result-section-asset")!.querySelector("svg")!.getAttribute("class"),
    ).toContain("circle-check");
  });

  it("크기마다 제목 · 설명 글자와 사이, 버튼 위가 다르다", () => {
    const actions = { primaryAction: { label: "다시 시도" } };
    render(
      <ResultSection
        kind="failure"
        title="문제가 생겼어요"
        description="잠시 뒤 다시 시도해 주세요."
        {...actions}
      />,
    );
    expect(slot("result-section-title")!.className).toContain("text-t8");
    expect(slot("result-section-description")!.className).toContain("mt-x3");
    expect(slot("result-section-description")!.className).toContain("text-t5");
    expect(slot("result-section-actions")!.className).toContain("mt-x7");

    act(() =>
      root.render(
        <ResultSection
          kind="failure"
          size="medium"
          title="거래를 불러오지 못했어요"
          description="잠시 뒤 다시 시도해 주세요."
          {...actions}
        />,
      ),
    );
    expect(slot("result-section-title")!.className).toContain("text-t5");
    expect(slot("result-section-description")!.className).toContain("mt-x2");
    expect(slot("result-section-description")!.className).toContain("text-t4");
    expect(slot("result-section-actions")!.className).toContain("mt-x6");
  });

  it("설명 · 버튼이 없으면 그 자리를 그리지 않는다", () => {
    render(<ResultSection kind="done" title="가져왔어요" />);
    expect(slot("result-section-description")).toBeNull();
    expect(slot("result-section-actions")).toBeNull();
  });

  it("첫 버튼은 neutralWeak medium 40, 둘째는 ghost small 36 + 위아래 −8 블리드", () => {
    const onPrimary = vi.fn();
    const onSecondary = vi.fn();
    render(
      <ResultSection
        kind="done"
        title="1,204건을 가져왔어요"
        primaryAction={{ label: "가계부로 가기", onClick: onPrimary }}
        secondaryAction={{ label: "다른 파일 가져오기", onClick: onSecondary }}
      />,
    );
    const [primary, secondary] = Array.from(
      slot("result-section-actions")!.children,
    ) as HTMLButtonElement[];
    expect(primary!.tagName).toBe("BUTTON");
    expect(primary!.getAttribute("type")).toBe("button");
    expect(primary!.className).toContain("bg-bg-neutral-weak");
    expect(primary!.className).toContain("h-[40px]");
    expect(secondary!.className).toContain("bg-transparent");
    expect(secondary!.className).toContain("h-[36px]");
    expect(secondary!.className).toContain("-my-x2");
    expect(secondary!.className).toContain("text-fg-neutral-muted");
    act(() => primary!.click());
    act(() => secondary!.click());
    expect(onPrimary).toHaveBeenCalledTimes(1);
    expect(onSecondary).toHaveBeenCalledTimes(1);
  });

  it("href 를 주면 링크로 그린다(Button asChild)", () => {
    render(
      <ResultSection
        icon={<Receipt />}
        title="페이지를 찾을 수 없어요"
        primaryAction={{ label: "홈으로", href: "/" }}
      />,
    );
    const link = slot("result-section-actions")!.firstElementChild!;
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/");
    expect(link.className).toContain("bg-bg-neutral-weak");
  });

  it("다시 시도 하는 동안은 버튼에 로딩을 건다 — aria-busy, 누르기를 삼킨다", () => {
    const onRetry = vi.fn();
    render(
      <ResultSection
        kind="failure"
        title="거래를 불러오지 못했어요"
        primaryAction={{ label: "다시 시도", onClick: onRetry, loading: true }}
      />,
    );
    const retry = slot("result-section-actions")!
      .firstElementChild as HTMLButtonElement;
    expect(retry.getAttribute("aria-busy")).toBe("true");
    act(() => retry.click());
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("ref · 나머지 속성은 묶음에 닿는다", () => {
    const ref = createRef<HTMLDivElement>();
    const box = render(
      <ResultSection
        ref={ref}
        id="empty-ledger"
        icon={<Receipt />}
        title="이번 달 거래가 없어요"
      />,
    );
    expect(ref.current).toBe(box);
    expect(box.id).toBe("empty-ledger");
  });

  it("버튼 앞 아이콘(icon) — 새로 만드는 동작에만, 글 앞에 놓인다", () => {
    render(
      <ResultSection
        icon={<Receipt />}
        title="저장된 프리셋이 없어요"
        primaryAction={{
          label: "프리셋 추가",
          icon: <Receipt data-testid="plus" />,
          onClick: () => {},
        }}
      />,
    );
    const btn = slot("result-section-actions")!
      .firstElementChild as HTMLElement;
    expect(btn.firstElementChild?.getAttribute("data-testid")).toBe("plus");
    expect(btn.textContent).toBe("프리셋 추가");
  });
});

// 연결 없음 실패 — 설명만 연결 글, 제목은 그대로(result-section.md "연결이 없어 실패했으면 설명만 바꿉니다", groo-design#340).
// 판정은 망 복귀 뒤 저절로 다시 부르기와 같은 함수(shared/api/offline-failure.ts) — 화면이 보는 질의 가운데 연결 없음 실패가 있는가
describe("ResultSection — 연결 없음 실패의 설명", () => {
  const config = (sentOffline: boolean) =>
    ({ headers: {}, sentOffline }) as unknown as InternalAxiosRequestConfig;
  // 보낼 때 오프라인이라 보내지 못함(요청 예산 · base.ts 와 같은 꼴)
  const offlineError = () =>
    new AxiosError("Network Error", AxiosError.ERR_NETWORK, config(true), {});
  // 온라인인데 서버에 닿지 못함 — 응답 없음
  const connectError = () =>
    new AxiosError("Network Error", AxiosError.ERR_NETWORK, config(false), {});
  // 서버가 답한 실패
  const serverError = () =>
    new AxiosError(
      "Server Error",
      AxiosError.ERR_BAD_RESPONSE,
      config(false),
      {},
      {
        status: 500,
        statusText: "",
        headers: {},
        config: config(false),
        data: null,
      },
    );

  function Failing({
    error,
    offlineDescription,
  }: {
    error: () => Error;
    offlineDescription?: boolean;
  }) {
    const q = useQuery({
      queryKey: ["failing"],
      queryFn: () => Promise.reject(error()),
      retry: false,
    });
    if (!q.isError) return null;
    return (
      <ResultSection
        kind="failure"
        size="medium"
        title="예산을 불러오지 못했어요"
        description="잠시 뒤 다시 시도해주세요."
        offlineDescription={offlineDescription}
      />
    );
  }

  async function renderFailing(
    error: () => Error,
    offlineDescription?: boolean,
  ) {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <Failing error={error} offlineDescription={offlineDescription} />
      </QueryClientProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });
    return client;
  }

  const text = () => ({
    title: slot("result-section-title")?.textContent,
    description: slot("result-section-description")?.textContent,
  });

  it("연결 없음이면 설명만 연결 글 — 제목은 그 자리 그대로", async () => {
    await renderFailing(offlineError);
    expect(text()).toEqual({
      title: "예산을 불러오지 못했어요",
      description: "인터넷 연결을 확인하고 다시 시도해주세요.",
    });
  });

  it.each([
    ["서버 오류(5xx)", serverError],
    ["서버에 닿지 못함(connect)", connectError],
  ])("%s 면 지금 글 그대로", async (_name, error) => {
    await renderFailing(error);
    expect(text()).toEqual({
      title: "예산을 불러오지 못했어요",
      description: "잠시 뒤 다시 시도해주세요.",
    });
  });

  it("offlineDescription={false}(화면 오류)는 연결 없음이어도 지금 글 그대로", async () => {
    await renderFailing(offlineError, false);
    expect(text().description).toBe("잠시 뒤 다시 시도해주세요.");
  });

  it("QueryClient 밖(데모 · 카탈로그)이면 늘 지금 글", () => {
    render(
      <ResultSection
        kind="failure"
        title="예산을 불러오지 못했어요"
        description="잠시 뒤 다시 시도해주세요."
      />,
    );
    expect(text().description).toBe("잠시 뒤 다시 시도해주세요.");
  });
});

// [다시 시도] 가 성공해 결과 자리째 내용으로 바뀌면 누른 단추가 사라진다 — 초점이 body 로 빠지지 않고 그 구역의 제목, 없으면 main
// (result-section.md Behavior). 초점이 그 단추에 있을 때만, 그사이 다른 곳으로 갔으면 그대로
describe("[다시 시도] 가 성공해 단추가 사라진 뒤 초점", () => {
  const screen = (failed: boolean, head = true) => (
    <main tabIndex={-1}>
      <section>
        {head && <h2>오늘 할 일 2개</h2>}
        <button type="button">밤하늘</button>
        <div>
          {failed ? (
            <ResultSection
              kind="failure"
              size="medium"
              title="밤하늘을 불러오지 못했어요"
              primaryAction={{ label: "다시 시도", onClick: () => {} }}
            />
          ) : (
            <p>오리온자리</p>
          )}
        </div>
      </section>
    </main>
  );
  const retry = () =>
    Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "다시 시도",
    )!;

  it("초점이 단추에 있었으면 사라진 뒤 그 구역의 머리로", () => {
    render(screen(true));
    act(() => retry().focus());
    render(screen(false));
    act(() => vi.runAllTimers());
    expect(document.activeElement?.textContent).toBe("오늘 할 일 2개");
    expect(document.activeElement?.getAttribute("tabindex")).toBe("-1");
  });

  it("머리가 없으면 main", () => {
    render(screen(true, false));
    act(() => retry().focus());
    render(screen(false, false));
    act(() => vi.runAllTimers());
    expect(document.activeElement?.tagName).toBe("MAIN");
  });

  it("초점이 단추에 없었으면 건드리지 않는다", () => {
    render(screen(true));
    const other = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "밤하늘",
    )!;
    act(() => other.focus());
    render(screen(false));
    act(() => vi.runAllTimers());
    expect(document.activeElement).toBe(other);
  });

  it("사라진 뒤 다른 곳이 초점을 가져가면 그대로 둔다", () => {
    render(screen(true));
    act(() => retry().focus());
    render(screen(false));
    const other = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "밤하늘",
    )!;
    act(() => other.focus());
    act(() => vi.runAllTimers());
    expect(document.activeElement).toBe(other);
  });

  it("시트 · 대화상자 안에서 머리가 없으면 main 이 아니라 그 표면", () => {
    const sheet = (failed: boolean) => (
      <>
        <main tabIndex={-1} />
        <div role="dialog" aria-label="캘린더 고르기" tabIndex={-1}>
          {failed ? (
            <ResultSection
              kind="failure"
              size="medium"
              title="캘린더를 불러오지 못했어요"
              primaryAction={{ label: "다시 시도", onClick: () => {} }}
            />
          ) : (
            <p>내 캘린더</p>
          )}
        </div>
      </>
    );
    render(sheet(true));
    act(() => retry().focus());
    render(sheet(false));
    act(() => vi.runAllTimers());
    expect(document.activeElement?.getAttribute("role")).toBe("dialog");
  });

  // 부르는 쪽이 data-slot 을 넘겨도(일정 실패 "calendar-load-failed" · 검색 실패 "searchable-list-error") 같은 길로 간다 — 단추가
  // 구역을 data-slot 으로 찾으면 덮인 표식 때문에 구역을 못 찾아 초점이 body 로 빠졌다(QA fix30 #860 실패 2)
  it("부르는 쪽이 data-slot 을 넘겨도 그 구역의 머리로", () => {
    const page = (failed: boolean) => (
      <main tabIndex={-1}>
        <h1>캘린더</h1>
        <div>
          {failed ? (
            <ResultSection
              data-slot="calendar-load-failed"
              kind="failure"
              size="medium"
              title="일정을 불러오지 못했어요"
              primaryAction={{ label: "다시 시도", onClick: () => {} }}
            />
          ) : (
            <p>11월 29일</p>
          )}
        </div>
      </main>
    );
    render(page(true));
    act(() => retry().focus());
    render(page(false));
    act(() => vi.runAllTimers());
    expect(document.activeElement?.textContent).toBe("캘린더");
  });

  it("앞 구역의 실패 글은 제목으로 치지 않는다 — 종목 시세와 차트가 함께 실패", () => {
    const stock = (failed: boolean) => (
      <main tabIndex={-1}>
        <h2>애플</h2>
        <div>
          <ResultSection
            kind="failure"
            size="medium"
            as="h3"
            title="시세를 불러오지 못했어요"
          />
        </div>
        <div>
          {failed ? (
            <ResultSection
              kind="failure"
              size="medium"
              title="차트를 불러오지 못했어요"
              primaryAction={{ label: "다시 시도", onClick: () => {} }}
            />
          ) : (
            <p>차트</p>
          )}
        </div>
      </main>
    );
    render(stock(true));
    act(() => retry().focus());
    render(stock(false));
    act(() => vi.runAllTimers());
    expect(document.activeElement?.textContent).toBe("애플");
  });

  it("머리 줄에 단추가 함께 있으면 줄이 아니라 그 안의 제목으로", () => {
    const tags = (failed: boolean) => (
      <main tabIndex={-1}>
        <div data-slot="list-header">
          <h2>메모 태그</h2>
          <button type="button">태그 추가</button>
        </div>
        {failed ? (
          <ResultSection
            kind="failure"
            size="medium"
            title="태그를 불러오지 못했어요"
            primaryAction={{ label: "다시 시도", onClick: () => {} }}
          />
        ) : (
          <p>독서</p>
        )}
      </main>
    );
    render(tags(true));
    act(() => retry().focus());
    render(tags(false));
    act(() => vi.runAllTimers());
    expect(document.activeElement?.tagName).toBe("H2");
  });

  // 실패일 때는 제목이 없고 성공하면 내용과 함께 제목이 나타나는 구역(거래 상세의 나눈 내역) — 사라지기 전에 찾으면 바로 앞 다른
  // 구역의 제목을 집는다. 구역이 제 제목의 id 를 일러두면 바뀐 뒤에 찾는다
  describe("구역이 제 제목을 일러둔다(titleId)", () => {
    const detail = (failed: boolean, count: number, titleId: string | null) => (
      <>
        <main tabIndex={-1} />
        <div role="dialog" aria-label="거래 상세" tabIndex={-1}>
          <h3>더 하기</h3>
          <ul />
          {!failed && count > 0 && (
            <h3 id="split-title">내역 분할 {count}개</h3>
          )}
          {failed && (
            <ResultSection
              kind="failure"
              size="medium"
              title="나눈 내역을 불러오지 못했어요"
              titleId={titleId}
              primaryAction={{ label: "다시 시도", onClick: () => {} }}
            />
          )}
        </div>
      </>
    );
    const after = (count: number, titleId: string | null) => {
      render(detail(true, count, titleId));
      act(() => retry().focus());
      render(detail(false, count, titleId));
      act(() => vi.runAllTimers());
      return document.activeElement;
    };

    it("새로 나타난 제 제목으로", () => {
      expect(after(2, "split-title")?.id).toBe("split-title");
    });
    it("내용이 비어 제목이 생기지 않으면 앞 구역의 제목이 아니라 표면", () => {
      expect(after(0, "split-title")?.getAttribute("role")).toBe("dialog");
    });
    it("제목이 없는 구역(null)이면 앞 구역의 제목이 아니라 표면", () => {
      expect(after(2, null)?.getAttribute("role")).toBe("dialog");
    });
    it("titleId 를 DOM 에 흘리지 않는다", () => {
      render(detail(true, 2, "split-title"));
      expect(container.querySelector("[titleid]")).toBeNull();
    });
  });

  // 진짜 대화상자(Radix)는 초점 있던 단추가 지워지면 곧바로 표면에 초점을 둔다(FocusScope) — 그것은 사용자가 옮긴 게 아니라
  // 제목으로 이어 가야 한다
  it("ds 대화상자 안에서도 표면에 머물지 않고 그 구역의 제목으로", async () => {
    vi.useRealTimers();
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    const dialog = (failed: boolean) => (
      <Dialog open onOpenChange={() => {}}>
        <DialogContent title="연결한 증권사">
          <DialogBody>
            <h3>계좌</h3>
            {failed ? (
              <ResultSection
                kind="failure"
                size="medium"
                title="계좌를 불러오지 못했어요"
                primaryAction={{ label: "다시 시도", onClick: () => {} }}
              />
            ) : (
              <p>생활 통장</p>
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>
    );
    render(dialog(true));
    const button = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent === "다시 시도",
    )!;
    act(() => button.focus());
    expect(document.activeElement).toBe(button);
    render(dialog(false));
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(document.activeElement?.textContent).toBe("계좌");
  });

  // 팝오버(role=dialog)는 body 로 portal 된다 — 머리를 찾으며 표면 밖으로 거슬러 올라 뒤 창의 제목(거래 추가 "2 / 2단계 …")을
  // 집으면 안 된다. 표면 안의 머리, 없으면 그 표면(QA fix30 #860 실패 1 — 1280 카테고리 고르기 팝오버)
  describe("팝오버 안", () => {
    const layered = (failed: boolean, popoverTitle: boolean) => (
      <>
        <main tabIndex={-1} />
        <div role="dialog" aria-label="거래 추가">
          <h2>2 / 2단계 지출 1,000원</h2>
          <button type="button">카테고리</button>
        </div>
        <div data-radix-popper-content-wrapper="">
          <div role="dialog" aria-label="카테고리 고르기" tabIndex={-1}>
            {popoverTitle && (
              <div data-slot="popover-header">
                <h2>카테고리</h2>
              </div>
            )}
            <div data-slot="popover-body">
              {failed ? (
                <ResultSection
                  kind="failure"
                  size="medium"
                  title="카테고리를 불러오지 못했어요"
                  primaryAction={{ label: "다시 시도", onClick: () => {} }}
                />
              ) : (
                <p>식비</p>
              )}
            </div>
          </div>
        </div>
      </>
    );

    it("머리가 없으면 뒤 창의 제목이 아니라 팝오버 표면", () => {
      render(layered(true, false));
      act(() => retry().focus());
      render(layered(false, false));
      act(() => vi.runAllTimers());
      expect(document.activeElement?.getAttribute("aria-label")).toBe(
        "카테고리 고르기",
      );
    });

    it("팝오버 머리가 있으면 그 제목", () => {
      render(layered(true, true));
      act(() => retry().focus());
      render(layered(false, true));
      act(() => vi.runAllTimers());
      expect(document.activeElement?.textContent).toBe("카테고리");
      expect(
        document.activeElement
          ?.closest("[role=dialog]")
          ?.getAttribute("aria-label"),
      ).toBe("카테고리 고르기");
    });
  });
});
