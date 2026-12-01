// 대화 그리기 — 근거 줄(누를 수 없음 · 비면 없음) · 흐린 글과 [새 대화] · 답 글의 HTML 은 글자로 · 금액 가리기 안내 · 코드별 Callout ·
// 닫힌 대화의 [이 주제로 새 대화] · 예시 칩은 칸만 채운다 · 대화는 틀의 본문, 입력 줄은 틀의 바닥 칸(2026-12-01 사용자 결정).
// 실제 패널 · 시트 틀(Body · Footer)에 담긴 모양은 chat-frame.test.tsx 가 본다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SnackbarProvider } from "@/shared/ds/snackbar";
import { i18n } from "@/shared/i18n/config";
import { EMPTY_CHAT, type AssistantChatState } from "@/features/assistant";
import { ChatView, type ChatFrame } from "./ChatView";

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
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// 틀 — 본문(스크롤 칸)과 바닥 칸만 그린다
const frame: ChatFrame = (content, footer, bodyRef) => (
  <>
    <div data-testid="frame-body" ref={bodyRef}>
      {content}
    </div>
    {footer && <div data-testid="frame-footer">{footer}</div>}
  </>
);
const frameBody = () =>
  container.querySelector<HTMLElement>("[data-testid=frame-body]")!;
const frameFooter = () =>
  container.querySelector<HTMLElement>("[data-testid=frame-footer]")!;

const handlers = () => ({
  onInput: vi.fn(),
  onSend: vi.fn(),
  onAction: vi.fn(),
  onContinueInNew: vi.fn(),
  onNewChat: vi.fn(),
});

function render(
  state: Partial<AssistantChatState>,
  extra: Partial<Parameters<typeof ChatView>[0]> = {},
) {
  const h = handlers();
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <SnackbarProvider>
          <ChatView
            state={{ ...EMPTY_CHAT, ...state }}
            input=""
            busy={false}
            maskNote={false}
            dailyLimit="0.30"
            frame={frame}
            {...h}
            {...extra}
          />
        </SnackbarProvider>
      </I18nextProvider>,
    ),
  );
  return h;
}
const text = () => container.textContent ?? "";
const buttons = () => Array.from(container.querySelectorAll("button"));
const byText = (t: string) => buttons().find((b) => b.textContent?.includes(t));

describe("ChatView", () => {
  it("빈 대화 — 예시 칩은 칸만 채우고 보내지 않는다", () => {
    const h = render({});
    expect(text()).toContain("가계부에 대해 물어보세요");
    act(() => byText("이번 달 식비는?")!.click());
    expect(h.onInput).toHaveBeenCalledWith("이번 달 식비는?");
    expect(h.onSend).not.toHaveBeenCalled();
  });

  it("근거 — 이름 '근거' 아래 [n] 제목 · 출처, 줄은 누를 수 없다 · 링크 없음", () => {
    render({
      turns: [
        {
          question: "예산은?",
          answer: "예산은 설정에서 정해요 [1]",
          outcome: "answered",
          sources: [
            { n: 1, title: "예산 정하기", from: "담다 사용 안내" },
            { n: 2, title: "출처 없음", from: "" },
          ],
        },
      ],
    });
    const box = container.querySelector("[data-slot=assistant-sources]")!;
    expect(box.textContent).toContain("근거");
    expect(box.textContent).toContain("[1] 예산 정하기");
    expect(box.textContent).toContain("담다 사용 안내");
    expect(box.querySelectorAll("button, a, [tabindex]")).toHaveLength(0);
    // 복사 버튼은 근거 아래
    const copy = byText("복사")!;
    expect(
      box.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("근거가 비면 줄 전체를 그리지 않는다", () => {
    render({
      turns: [{ question: "q", answer: "a", outcome: "answered", sources: [] }],
    });
    expect(container.querySelector("[data-slot=assistant-sources]")).toBeNull();
  });

  it("답 글의 HTML · 주소는 글자로 — 요소 · 링크를 만들지 않는다", () => {
    render({
      turns: [
        {
          question: "q",
          answer:
            '<img src=x onerror="alert(1)"> https://evil.example **굵게**',
          outcome: "answered",
          sources: [],
        },
      ],
    });
    const answer = container.querySelector("[data-slot=assistant-answer]")!;
    expect(answer.querySelector("img")).toBeNull();
    expect(answer.querySelector("a")).toBeNull();
    expect(answer.textContent).toContain("<img src=x");
    expect(answer.querySelector("strong")?.textContent).toBe("굵게");
  });

  it("blocked · refused 는 흐린 글 + 마지막 턴이면 [새 대화], 그 밖은 보통 글 · 버튼 없음", () => {
    const h = render({
      turns: [
        { question: "a", answer: "보통", outcome: "limit", sources: [] },
        { question: "b", answer: "막힘", outcome: "refused", sources: [] },
      ],
    });
    const answers = container.querySelectorAll("[data-slot=assistant-answer]");
    expect(answers[0]!.className).toContain("text-fg-neutral");
    expect(answers[0]!.className).not.toContain("muted");
    expect(answers[1]!.className).toContain("text-fg-neutral-muted");
    act(() => byText("새 대화")!.click());
    expect(h.onNewChat).toHaveBeenCalled();
  });

  it("금액 가리기 안내는 가려진 것이 있을 때만", () => {
    render({});
    expect(text()).not.toContain("금액을 가리지 않아요");
    render({}, { maskNote: true });
    expect(text()).toContain("금액을 가리지 않아요");
  });

  it("코드별 Callout — 끊김은 [다시 묻기](요금 안내) · 잠시 뒤는 버튼 없음 · 상한은 [설정으로]", () => {
    const h = render({ failure: { question: "q", code: "timeout" } });
    expect(text()).toContain("요금이 한 번 더");
    act(() => byText("다시 묻기")!.click());
    expect(h.onAction).toHaveBeenCalledWith("retry");

    render({ failure: { question: "q", code: "busy" } });
    expect(container.querySelector("[data-slot=callout-actions]")).toBeNull();

    const h3 = render({ failure: { question: "q", code: "daily_cost" } });
    expect(text()).toContain("$0.30");
    act(() => byText("설정으로")!.click());
    expect(h3.onAction).toHaveBeenCalledWith("settings");
  });

  it("진행 단계는 번역한 글로", () => {
    render({ pending: { question: "q", step: "my_data" } });
    expect(text()).toContain("내 자료 읽는 중");
  });

  it("닫힌 대화 — 입력 줄 자리에 [이 주제로 새 대화], 20턴이면 그 까닭", () => {
    const turns = Array.from({ length: 20 }, (_, i) => ({
      question: `q${i}`,
      answer: "a",
      outcome: "answered",
      sources: [],
    }));
    const h = render({ closed: true, turns });
    expect(container.querySelector("textarea")).toBeNull();
    expect(text()).toContain("20번까지");
    act(() => byText("이 주제로 새 대화")!.click());
    expect(h.onContinueInNew).toHaveBeenCalled();
  });

  it("보내기는 글이 있을 때만 · Enter 로 보내고 Shift+Enter 는 줄바꿈", () => {
    const h = render({}, { input: "" });
    const send = container.querySelector<HTMLButtonElement>(
      "button[aria-label=보내기]",
    )!;
    expect(send.disabled).toBe(true);
    render({}, { input: "식비?", ...h });
    const area = container.querySelector("textarea")!;
    act(() => {
      area.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          shiftKey: true,
          bubbles: true,
        }),
      );
    });
    expect(h.onSend).not.toHaveBeenCalled();
    act(() => {
      area.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    expect(h.onSend).toHaveBeenCalledTimes(1);
  });

  it("대화는 틀의 본문(스크롤 칸), 입력 줄은 틀의 바닥 칸 — 버튼 줄은 본문 맨 위, 스크롤 · 음수 여백은 두지 않는다", () => {
    render(
      {
        turns: [
          { question: "q", answer: "a", outcome: "answered", sources: [] },
        ],
      },
      { top: <div data-testid="top-bar">버튼 줄</div> },
    );
    const chat = container.querySelector("[data-slot=assistant-chat]")!;
    const composer = container.querySelector("[data-slot=assistant-composer]")!;
    expect(chat.parentElement).toBe(frameBody());
    expect(composer.parentElement).toBe(frameFooter());
    expect(frameBody().contains(composer)).toBe(false);
    expect(composer.querySelector("textarea")).not.toBeNull();
    expect(frameBody().querySelector("textarea")).toBeNull();
    // 스크롤 칸은 틀의 본문(부품 Body) — 대화 · 입력 줄은 스크롤하지 않는다. 옛 안쪽 스크롤 칸은 없다
    expect(
      container.querySelector("[data-slot=assistant-chat-scroll]"),
    ).toBeNull();
    for (const el of [chat, composer]) {
      expect(el.className).not.toContain("overflow-y");
      expect(el.className).not.toMatch(/(^|\s)-m[xytblr]?-/);
      // 좌우 · 위 초점 고리 자리는 부품 본문 · 바닥 칸의 여백이 갖는다 — 화면이 따로 두지 않는다
      expect(el.className).not.toMatch(/(^|\s)p[xyt]?-x1(\s|$)/);
    }
    // 입력 줄은 바닥 칸의 폭을 다 쓴다(Bottom Sheet 바닥은 ResponsivePair · Side Panel 바닥은 오른쪽 정렬)
    expect(composer.className).toMatch(/(^|\s)w-full(\s|$)/);
    // 턴 사이 · 버튼 줄 아래 20
    expect(chat.className).toMatch(/(^|\s)gap-x5(\s|$)/);
    expect(chat.firstElementChild?.getAttribute("data-testid")).toBe("top-bar");
    expect(chat.querySelector("[data-slot=assistant-turn]")).not.toBeNull();
  });

  it("닫힌 대화의 안내 + [이 주제로 새 대화]도 바닥 칸", () => {
    render({
      closed: true,
      turns: [{ question: "q", answer: "a", outcome: "answered", sources: [] }],
    });
    const composer = container.querySelector("[data-slot=assistant-composer]")!;
    expect(composer.parentElement).toBe(frameFooter());
    expect(frameBody().contains(composer)).toBe(false);
    expect(composer.textContent).toContain("이 주제로 새 대화");
  });

  it("새 질문 · 진행 · 답 · 실패가 오면 본문(스크롤 칸)을 맨 아래로 내린다", () => {
    const spy = vi.spyOn(Element.prototype, "scrollTo");
    try {
      render({});
      const scroll = frameBody();
      Object.defineProperty(scroll, "scrollHeight", {
        configurable: true,
        value: 1234,
      });
      const toBottom = () =>
        spy.mock.contexts.filter((c, i) => {
          const arg = spy.mock.calls[i]?.[0] as ScrollToOptions | undefined;
          return c === scroll && arg?.top === 1234;
        }).length;

      // 새 질문 — 진행 시작
      spy.mockClear();
      render({ pending: { question: "식비?", step: null } });
      expect(toBottom()).toBe(1);
      // 진행 단계가 바뀜
      spy.mockClear();
      render({ pending: { question: "식비?", step: "my_data" } });
      expect(toBottom()).toBe(1);
      // 답이 옴
      spy.mockClear();
      render({
        turns: [
          {
            question: "식비?",
            answer: "3만 원",
            outcome: "answered",
            sources: [],
          },
        ],
      });
      expect(toBottom()).toBe(1);
      // 다음 질문이 실패
      spy.mockClear();
      render({
        turns: [
          {
            question: "식비?",
            answer: "3만 원",
            outcome: "answered",
            sources: [],
          },
        ],
        failure: { question: "또?", code: "timeout" },
      });
      expect(toBottom()).toBe(1);
      // 같은 상태로 다시 그려도(입력만 바뀜) 내리지 않는다 — 읽던 자리를 빼앗지 않는다
      spy.mockClear();
      render(
        {
          turns: [
            {
              question: "식비?",
              answer: "3만 원",
              outcome: "answered",
              sources: [],
            },
          ],
          failure: { question: "또?", code: "timeout" },
        },
        { input: "다음" },
      );
      expect(toBottom()).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });
});
