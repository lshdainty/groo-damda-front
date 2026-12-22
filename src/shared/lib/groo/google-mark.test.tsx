// Google "G" 표시 — 상표 네 색 그대로(라이트 · 다크 같은 색) · 장식이라 읽지 않음 · 크기는 놓인 자리가 정함.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { GoogleMark } from "./google-mark";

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
});
