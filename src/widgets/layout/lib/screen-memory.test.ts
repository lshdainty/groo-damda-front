import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  MAX_SPOTS,
  enterScreen,
  resetScreenMemory,
  restoreScreen,
  watchScreen,
} from "./screen-memory";

let main: HTMLElement;
let unwatch: () => void;

beforeEach(() => {
  resetScreenMemory();
  main = document.createElement("main");
  main.id = "main";
  document.body.appendChild(main);
  unwatch = watchScreen();
});
afterEach(() => {
  unwatch();
  main.remove();
});

const scrollTo = (y: number) => {
  main.scrollTop = y;
  main.dispatchEvent(new Event("scroll"));
};

describe("화면 기억", () => {
  it("스크롤하거나 누르기 전에는 기억이 없다 — 뒤로 와도 돌려줄 것이 없어 앞으로 갈 때와 같다", () => {
    enterScreen("k1");
    expect(restoreScreen("k1")).toBe(false);
  });

  it("스크롤하면 그 화면의 기억이 생긴다", () => {
    enterScreen("k1");
    scrollTo(120);
    const stop = restoreScreen("k1");
    expect(stop).not.toBe(false);
    if (stop) stop();
  });

  it(`최근 ${MAX_SPOTS} 화면만 기억한다 — 가장 오래된 것부터 버린다`, () => {
    for (let i = 0; i < MAX_SPOTS + 5; i++) {
      enterScreen(`k${i}`);
      scrollTo(i + 1);
    }
    expect(restoreScreen("k0")).toBe(false);
    expect(restoreScreen("k4")).toBe(false);
    const stop = restoreScreen(`k${MAX_SPOTS + 4}`);
    expect(stop).not.toBe(false);
    if (stop) stop();
  });
});

// 상세에서 지우고 돌아왔다 — 떠날 때 누른 줄이 곧 사라지거나(목록을 다시 받아 빠진다) 이미 없으면 그 목록 머리로 간다(QA 12-30,
// 자산 목록 → 계좌 상세 → ⋮ → 삭제 뒤 1280 main · 375 body). 닫힌 뒤 초점과 같은 길 — 줄 → 목록 머리 → main(alert-dialog.md)
describe("화면 기억 — 누른 줄이 지워진 목록으로 돌아왔다", () => {
  const build = (names: string[]) => {
    main.innerHTML = "";
    const section = document.createElement("section");
    const head = document.createElement("h2");
    head.textContent = `계좌 · 예금 ${names.length}개`;
    const list = document.createElement("ul");
    list.dataset.slot = "list";
    for (const n of names) {
      const li = document.createElement("li");
      li.dataset.slot = "list-item";
      const b = document.createElement("button");
      b.textContent = n;
      li.appendChild(b);
      list.appendChild(li);
    }
    section.append(head, list);
    main.appendChild(section);
    return {
      head,
      button: (n: string) =>
        [...list.querySelectorAll("button")].find((b) => b.textContent === n)!,
    };
  };
  const frames = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it("돌려놓은 줄이 곧 빠지면 그 목록 머리로 간다", async () => {
    enterScreen("list");
    build(["A", "B", "C"]).button("B").focus();
    enterScreen("detail");
    enterScreen("list");
    const dom = build(["A", "B", "C"]);
    const stop = restoreScreen("list");
    await frames(50);
    expect(document.activeElement).toBe(dom.button("B"));
    dom.button("B").closest("li")!.remove();
    await frames(0);
    expect(document.activeElement).toBe(dom.head);
    if (stop) stop();
  });

  it("돌아왔을 때 줄이 이미 없으면 기다린 뒤 목록 머리(개수가 바뀐 머리도 같은 자리)로 간다", async () => {
    enterScreen("list");
    build(["A", "B", "C"]).button("B").focus();
    enterScreen("detail");
    enterScreen("list");
    const dom = build(["A", "C"]);
    const stop = restoreScreen("list");
    await frames(1700);
    expect(document.activeElement).toBe(dom.head);
    if (stop) stop();
  });

  it("목록 머리도 없으면 본문(main)", async () => {
    enterScreen("list");
    build(["A", "B"]).button("B").focus();
    enterScreen("detail");
    enterScreen("list");
    main.innerHTML = "<p>비었어요</p>";
    main.tabIndex = -1; // 셸의 main 과 같다
    const stop = restoreScreen("list");
    await frames(1700);
    expect(document.activeElement).toBe(main);
    if (stop) stop();
  });
});
