import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import "@/shared/i18n";

import { subScreenHead } from "../model/sub-screen-head";
import { SubScreenHead } from "./SubScreenHead";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (path: string) =>
  act(() => root.render(<SubScreenHead head={subScreenHead(path)!} />));

// 셸이 남기는 폰 하위 화면 머리 — 평소 머리와 같은 부품(Top Navigation standard · ← · 제목)
describe("SubScreenHead", () => {
  it("표에 있는 하위 화면 — ← 와 그 화면의 머리 제목", () => {
    render("/desk/dutch-pay");
    expect(
      host.querySelector("[data-slot=top-navigation-back-button]"),
    ).not.toBeNull();
    expect(
      host.querySelector("[data-slot=top-navigation-title]")?.textContent,
    ).toBe("더치페이");
  });

  it("표에 없는 경로는 ← 만 — 제목을 지어내지 않는다", () => {
    render("/desk/todo/somewhere");
    expect(
      host.querySelector("[data-slot=top-navigation-back-button]"),
    ).not.toBeNull();
    expect(host.querySelector("[data-slot=top-navigation-title]")).toBeNull();
    expect(host.querySelector("h1")).toBeNull();
  });
});
