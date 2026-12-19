import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installCopyClean, stripInvisibleBreaks } from "./copy-clean";

// 영어 부호 금액 — 부호 뒤 U+2060(ds withJoiners 의 잇기 상자) 이 든 화면 글 "−₩13,900"
const SIGNED = "\u2212\u2060\u20a913,900";

/** 붙여 넣은 금액을 숫자로 — −→- · ₩ · 쉼표를 걷고 Number(계산기 · 표가 하는 일) */
const asNumber = (text: string) =>
  Number(text.replace(/−/g, "-").replace(/[₩,]/g, ""));

/** 클립보드 대신 — setData 로 넣은 값을 모은다 */
const fakeClipboard = () => {
  const store = new Map<string, string>();
  return {
    store,
    data: {
      setData: (type: string, value: string) => store.set(type, value),
      getData: (type: string) => store.get(type) ?? "",
    },
  };
};

/** node 의 글 전체를 고르고 copy 를 쏜다 — 기본 복사를 막았는지 · 클립보드에 무엇이 들었는지 */
const copyFrom = (node: Node, target: EventTarget = node) => {
  const range = document.createRange();
  range.selectNodeContents(node);
  const sel = document.getSelection()!;
  sel.removeAllRanges();
  sel.addRange(range);
  const clip = fakeClipboard();
  const event = new Event("copy", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: clip.data });
  target.dispatchEvent(event);
  return { prevented: event.defaultPrevented, store: clip.store };
};

let uninstall = () => {};
beforeEach(() => {
  uninstall = installCopyClean(document);
});
afterEach(() => {
  uninstall();
  document.body.innerHTML = "";
  document.getSelection()?.removeAllRanges();
});

describe("stripInvisibleBreaks — 복사에서 빼는 글자는 U+2060 · U+200B 둘", () => {
  it("두 글자만 빼고 나머지(U+00A0 · U+2212 · 쉼표)는 둔다", () => {
    expect(stripInvisibleBreaks(SIGNED)).toBe("−₩13,900");
    expect(stripInvisibleBreaks("Oct 1 –\u200bOct 5")).toBe("Oct 1 –Oct 5");
    expect(stripInvisibleBreaks("3\u00a0months")).toBe("3\u00a0months");
    expect(stripInvisibleBreaks("\u2060\u200b\u2060")).toBe("");
  });
});

describe("문서 copy — 고른 글에 이 글자가 있으면 빼고 클립보드에", () => {
  it("“−(U+2060)₩13,900” 을 고르면 text/plain 이 U+2060 없는 “−₩13,900” 이고 숫자로 읽힌다", () => {
    const p = document.createElement("p");
    p.textContent = SIGNED;
    document.body.append(p);
    const { prevented, store } = copyFrom(p);
    expect(prevented).toBe(true);
    expect(store.get("text/plain")).toBe("−₩13,900");
    expect(store.get("text/plain")).not.toContain("\u2060");
    expect(asNumber(store.get("text/plain")!)).toBe(-13900);
    // 그대로였다면 숫자로 읽히지 않는다(QA 실측)
    expect(asNumber(SIGNED)).toBeNaN();
  });

  it("text/html 도 넣는다 — 고른 범위를 직렬화하고 같은 글자를 뺀다", () => {
    const p = document.createElement("p");
    p.innerHTML = `<span data-amount-word="">${SIGNED}</span> left\u200b`;
    document.body.append(p);
    const { store } = copyFrom(p);
    const html = store.get("text/html")!;
    expect(html).toBe('<span data-amount-word="">−₩13,900</span> left');
    expect(html).not.toMatch(/[\u2060\u200b]/);
    expect(store.get("text/plain")).toBe("−₩13,900 left");
  });

  it("화면 글은 그대로다 — 줄바꿈 글자는 문서에 남는다", () => {
    const p = document.createElement("p");
    p.textContent = SIGNED;
    document.body.append(p);
    copyFrom(p);
    expect(p.textContent).toBe(SIGNED);
  });

  it("이 글자가 없으면 기본 복사 그대로 — 막지 않고 클립보드에 넣지 않는다", () => {
    const p = document.createElement("p");
    p.textContent = "−₩13,900";
    document.body.append(p);
    const { prevented, store } = copyFrom(p);
    expect(prevented).toBe(false);
    expect(store.size).toBe(0);
  });

  it("입력칸 · textarea · contenteditable 안의 복사는 건드리지 않는다", () => {
    const input = document.createElement("input");
    input.value = SIGNED;
    const area = document.createElement("textarea");
    area.value = SIGNED;
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    editable.innerHTML = `<b>${SIGNED}</b>`;
    document.body.append(input, area, editable);
    // 칸 안 글은 문서 선택에 잡히지 않아 칸 옆 글자를 골라 둔 채 칸에서 쏜다(브라우저는 이벤트 대상이 칸이다)
    const p = document.createElement("p");
    p.textContent = SIGNED;
    document.body.append(p);
    for (const field of [input, area]) {
      const { prevented, store } = copyFrom(p, field);
      expect(prevented, field.tagName).toBe(false);
      expect(store.size, field.tagName).toBe(0);
    }
    const { prevented, store } = copyFrom(editable.firstChild!);
    expect(prevented).toBe(false);
    expect(store.size).toBe(0);
  });

  it("고른 것이 없으면(접힌 선택) 아무것도 하지 않는다", () => {
    document.getSelection()?.removeAllRanges();
    const clip = fakeClipboard();
    const event = new Event("copy", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: clip.data });
    document.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(clip.store.size).toBe(0);
  });

  it("두 번 걸어도 한 번만 처리한다", () => {
    const again = installCopyClean(document);
    const p = document.createElement("p");
    p.textContent = SIGNED;
    document.body.append(p);
    let sets = 0;
    const range = document.createRange();
    range.selectNodeContents(p);
    document.getSelection()!.removeAllRanges();
    document.getSelection()!.addRange(range);
    const event = new Event("copy", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: { setData: () => sets++ },
    });
    p.dispatchEvent(event);
    expect(sets).toBe(2); // text/plain · text/html 한 벌
    again();
  });
});

describe("앱 시작에서 한 번 건다", () => {
  it("main.tsx 가 installCopyClean() 을 부른다", () => {
    const main = fs.readFileSync(
      path.join(__dirname, "../../main.tsx"),
      "utf8",
    );
    expect(main).toMatch(/^installCopyClean\(\);$/m);
  });
});
