// Google "G" 표시 — 상표 네 색 그대로(라이트 · 다크 · 막힌 줄 같은 색) · 장식이라 읽지 않음 · 크기는 놓인 자리가 정함.
// 스펙: groo-design#330 list.md Prefix "로그인 제공자 줄은 제공자 로고 22".
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { List, ListButtonItem } from "@/shared/ds/list";

import { GoogleMark } from "./google-mark";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const BRAND = ["#4285F4", "#34A853", "#FBBC05", "#EA4335"];

const mount = () => {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<GoogleMark />);
  document.body.appendChild(host);
  return host.querySelector("svg")!;
};

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.classList.remove("dark");
});

describe("GoogleMark", () => {
  it("네 조각이 상표 네 색이고 토큰 · currentColor 를 쓰지 않는다", () => {
    const fills = [...mount().querySelectorAll("path")].map((p) =>
      p.getAttribute("fill"),
    );
    expect(fills).toEqual(BRAND);
  });

  it("다크에서도 같은 색이다 — 테마 클래스가 색을 바꿀 자리가 없다", () => {
    const light = mount().outerHTML;
    document.body.innerHTML = "";
    document.documentElement.classList.add("dark");
    const svg = mount();
    expect(svg.outerHTML).toBe(light);
    expect(svg.outerHTML).not.toMatch(/currentColor|var\(|dark:/);
  });

  it("24 격자 · 크기 속성 없음 — 크기는 놓인 자리(List 앞 자리 22px)가 정한다", () => {
    const svg = mount();
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(svg.hasAttribute("width")).toBe(false);
    expect(svg.hasAttribute("height")).toBe(false);
    expect(svg.getAttribute("class")).toBeNull();
  });

  it("장식이라 읽지 않는다 — 뜻은 줄 제목이 말한다", () => {
    const svg = mount();
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
  });

  it("막힌 줄 앞 자리에서도 제 색 그대로 — 비활성 색 · 불투명도가 로고에 닿지 않는다", () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() =>
      root.render(
        <List>
          <ListButtonItem
            disabled
            prefix={<GoogleMark />}
            title="Google"
            onClick={() => {}}
          />
        </List>,
      ),
    );
    const svg = host.querySelector('svg[data-slot="google-mark"]')!;
    const prefix = svg.closest('[data-slot="list-prefix"]')!;
    // 막힌 줄인지부터 — 앞 자리가 비활성 글자 색을 받는다
    expect(prefix.className).toContain("text-fg-disabled");
    // 그래도 로고 네 조각은 고정 색이라 그 색을 쓰지 않는다
    expect(
      [...svg.querySelectorAll("path")].map((p) => p.getAttribute("fill")),
    ).toEqual(BRAND);
    // 로고 위 어디에도 흐리게 하는 것이 없다
    for (
      let el: Element | null = svg;
      el && el !== host;
      el = el.parentElement
    ) {
      expect(el.getAttribute("class") ?? "").not.toMatch(/(^|\s|:)opacity-/);
      expect((el as HTMLElement).style?.opacity ?? "").toBe("");
    }
    act(() => root.unmount());
  });
});
