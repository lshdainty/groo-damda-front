import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Input } from "./input";

const classesOf = (html: string) =>
  (/class="([^"]*)"/.exec(html)?.[1] ?? "").split(/\s+/);

describe("옛 Input", () => {
  it("search 는 1280(lg) 미만에서 글 t5 16 그대로, 이상에서만 t3 — iOS Safari 의 초점 확대를 막는다", () => {
    const list = classesOf(
      renderToStaticMarkup(<Input search aria-label="검색" />),
    );
    expect(list).toContain("text-t5");
    expect(list).toContain("lg:text-t3");
    expect(list).not.toContain("text-t3");
  });
});
