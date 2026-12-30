import { afterEach, describe, expect, it, vi } from "vitest";

import { captureAnchor, focusKeepingPlace, focusOpener } from "./overlay-utils";

// 닫힌 뒤 초점 — 연 자리(트리거 · 열 때 초점이 있던 곳)가 사라졌으면 그 줄 → 목록 머리 → main (alert-dialog.md 닫힌 뒤)

afterEach(() => {
  document.body.innerHTML = "";
});

function page() {
  document.body.innerHTML = `
    <main>
      <section>
        <h2 id="head">자주 쓰는 거래</h2>
        <ul id="list">
          <li id="row1"><span>점심</span><button id="menu1">더보기</button></li>
          <li id="row2"><span>커피</span><button id="menu2">더보기</button></li>
        </ul>
      </section>
    </main>`;
  const $ = (id: string) => document.getElementById(id)!;
  return { $ };
}

describe("focusOpener — 연 자리가 남아 있으면 거기로", () => {
  it("트리거가 문서에 있으면 트리거로 간다(옛 동작 그대로)", () => {
    const { $ } = page();
    focusOpener($("menu1"), captureAnchor($("menu2")));
    expect(document.activeElement).toBe($("menu1"));
  });

  it("트리거가 없고 열 때 초점이 있던 곳이 남아 있으면 그곳으로", () => {
    const { $ } = page();
    focusOpener(null, captureAnchor($("menu2")));
    expect(document.activeElement).toBe($("menu2"));
  });

  it("옛 호출(요소만 줌)도 같다", () => {
    const { $ } = page();
    focusOpener(null, $("menu2"));
    expect(document.activeElement).toBe($("menu2"));
  });
});

describe("focusOpener — 연 자리가 사라졌으면 그 줄 → 목록 머리 → main", () => {
  it("연 자리(⋮)만 사라지고 줄이 남았으면 줄 안의 첫 초점 가능한 곳", () => {
    const { $ } = page();
    $("row1").insertAdjacentHTML(
      "beforeend",
      '<a href="#x" id="link1">열기</a>',
    );
    const anchor = captureAnchor($("menu1"));
    $("menu1").remove();
    focusOpener($("menu1"), anchor);
    expect(document.activeElement).toBe($("link1"));
  });

  it("줄 안에 초점 가능한 곳이 없으면 줄 자체에(tabindex -1)", () => {
    const { $ } = page();
    const anchor = captureAnchor($("menu1"));
    $("menu1").remove();
    focusOpener(null, anchor);
    expect(document.activeElement).toBe($("row1"));
    expect($("row1").getAttribute("tabindex")).toBe("-1");
  });

  it("줄이 지워졌으면 목록 머리(제목)로", () => {
    const { $ } = page();
    const anchor = captureAnchor($("menu1"));
    $("row1").remove();
    focusOpener($("menu1"), anchor);
    expect(document.activeElement).toBe($("head"));
  });

  it("앞 줄의 제목 · 하위 목록을 품은 부모 줄은 머리가 아니다 — 지운 줄 위로 목록 머리까지 간다", () => {
    document.body.innerHTML = `
      <main>
        <div data-slot="list-header" id="head"><h2>지출 카테고리</h2></div>
        <ul data-slot="list">
          <li data-slot="list-parent-item" id="food">
            <span data-slot="list-title"><h3>식비</h3></span>
            <ul><li data-slot="list-item" id="lunch"><button id="b-lunch">점심</button></li></ul>
          </li>
          <li data-slot="list-parent-item" id="bus"><button id="b-bus">교통</button></li>
        </ul>
      </main>`;
    const $ = (id: string) => document.getElementById(id)!;
    const busAnchor = captureAnchor($("b-bus"));
    $("bus").remove();
    focusOpener(null, busAnchor);
    expect(document.activeElement).toBe($("head"));
    // 하위 줄도 — 부모 줄의 제목으로 가지 않는다
    const lunchAnchor = captureAnchor($("b-lunch"));
    $("lunch").remove();
    focusOpener(null, lunchAnchor);
    expect(document.activeElement).toBe($("head"));
  });

  it("머리도 없으면 main 으로", () => {
    const { $ } = page();
    const anchor = captureAnchor($("menu1"));
    $("row1").remove();
    $("head").remove();
    focusOpener(null, anchor);
    expect(document.activeElement).toBe(document.querySelector("main"));
  });

  it("줄 둘레를 잡지 못했어도(줄 밖에서 열었다) main 으로 빠진다 — body 로 떨어지지 않는다", () => {
    page();
    const orphan = document.createElement("button");
    document.querySelector("main")!.appendChild(orphan);
    const anchor = captureAnchor(orphan);
    orphan.remove();
    focusOpener(null, anchor);
    expect(document.activeElement).toBe(document.querySelector("main"));
  });

  it("표는 표 머리(thead)로", () => {
    document.body.innerHTML = `
      <main><table><thead id="thead"><tr><th>이름</th></tr></thead>
        <tbody><tr id="r1"><td><button id="b1">⋮</button></td></tr></tbody></table></main>`;
    const anchor = captureAnchor(document.getElementById("b1"));
    document.getElementById("r1")!.remove();
    focusOpener(null, anchor);
    expect(document.activeElement).toBe(document.getElementById("thead"));
  });

  it("List 는 list-header 로", () => {
    document.body.innerHTML = `
      <main><div data-slot="list"><div data-slot="list-header" id="lh">목록</div>
        <ul><li data-slot="list-item" id="it1"><button id="b1">⋮</button></li></ul></div></main>`;
    const anchor = captureAnchor(document.getElementById("b1"));
    document.getElementById("it1")!.remove();
    focusOpener(null, anchor);
    expect(document.activeElement).toBe(document.getElementById("lh"));
  });
});

describe("focusOpener — 겹침 표면 안에서 연 표면(상세 → ⋮ → 확인창)", () => {
  function nested() {
    const { $ } = page();
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div role="dialog" id="detail" tabindex="-1"><button id="more">⋮</button><p>본문</p></div>
       <div role="alertdialog" id="ask" tabindex="-1"></div>`,
    );
    // 줄 2 를 눌러 상세를 열고(상세가 둘레를 맡긴다), 상세 안 ⋮ 에서 확인창을 연다
    captureAnchor($("menu2"), $("detail"));
    const anchor = captureAnchor($("more"), $("ask"));
    return { $, anchor };
  }

  it("확인창 · 상세 · 줄이 한꺼번에 사라지면 상세를 연 줄의 목록 머리로 — main 으로 빠지지 않는다", () => {
    const { $, anchor } = nested();
    $("row2").remove();
    $("detail").remove();
    $("ask").remove();
    focusOpener(null, anchor);
    expect(document.activeElement).toBe($("head"));
  });

  it("상세는 사라졌지만 상세를 연 줄이 남아 있으면 그 줄로", () => {
    const { $, anchor } = nested();
    $("detail").remove();
    $("ask").remove();
    focusOpener(null, anchor);
    expect(document.activeElement).toBe($("menu2"));
  });

  it("상세가 남아 있는데 연 자리(⋮)만 사라졌으면 상세에 둔다 — 열린 상세 밖으로 빠지지 않는다", () => {
    const { $, anchor } = nested();
    $("more").remove();
    $("ask").remove();
    focusOpener(null, anchor);
    expect(document.activeElement).toBe($("detail"));
  });
});

describe("focusOpener — 창 안 ⋮ 의 띄운 메뉴(1280 이상 Menu)에서 연 확인창", () => {
  // 1280 이상 Menu 는 body 에 따로 그려진다 — 메뉴 줄에서 거슬러 오르면 창 · 줄이 없다. 창의 ⋮ → [삭제] 가 창을 닫으며 확인창을 열면
  // 열 때 초점이 body 라 방금 누른 메뉴 줄의 둘레를 쓰는데, 그 둘레가 창으로 이어지지 않아 main 으로 빠졌다(QA 12-25 W2 F4)
  function viaMenu() {
    const { $ } = page();
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div role="dialog" id="edit" tabindex="-1"><button id="more">⋮</button></div>
       <div role="menu" data-slot="menu-content" aria-labelledby="more"><div role="menuitem" tabindex="-1" id="del">삭제</div></div>`,
    );
    captureAnchor($("menu2"), $("edit")); // 줄 2 를 눌러 창을 열었다
    $("del").click(); // 메뉴 [삭제]
    // 메뉴 · 창이 닫히고 확인창이 열린다 — 열 때 초점은 body
    $("del").closest("[role=menu]")!.remove();
    $("edit").remove();
    const anchor = captureAnchor(document.body);
    return { $, anchor };
  }

  it("메뉴 줄의 둘레는 메뉴를 연 ⋮ 의 창으로 이어진다", () => {
    const { $, anchor } = viaMenu();
    expect(anchor.surface?.id).toBe("edit");
    expect(anchor.parent?.opener).toBe($("menu2"));
  });

  it("[취소] — 창을 연 줄로 간다", () => {
    const { $, anchor } = viaMenu();
    focusOpener(null, anchor);
    expect(document.activeElement).toBe($("menu2"));
  });

  it("[삭제] — 그 줄도 지워졌으면 목록 머리로 간다", () => {
    const { $, anchor } = viaMenu();
    $("row2").remove();
    focusOpener(null, anchor);
    expect(document.activeElement).toBe($("head"));
  });

  it("목록 줄 ⋮ 의 메뉴면 그 줄을 둘레로 잡는다", () => {
    const { $ } = page();
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div role="menu" data-slot="menu-content" aria-labelledby="menu1"><div role="menuitem" tabindex="-1" id="del1">삭제</div></div>`,
    );
    const anchor = captureAnchor($("del1"));
    expect(anchor.row).toBe($("row1"));
    expect(anchor.head).toBe($("head"));
  });
});

describe("captureAnchor — 열 때 초점이 이미 빠졌으면 방금 누른 곳의 둘레", () => {
  it("누른 단추가 열기 전에 지워졌어도(창 [삭제] → 창 닫힘 + 확인창) 누를 때의 줄 · 머리를 쓴다", () => {
    const { $ } = page();
    const pressed = $("menu1");
    pressed.click();
    pressed.remove();
    const anchor = captureAnchor(document.body);
    expect(anchor.opener).toBe(pressed);
    expect(anchor.row).toBe($("row1"));
    expect(anchor.head).toBe($("head"));
  });

  it("누른 지 오래면(1초 넘음) 쓰지 않는다 — 다른 일로 연 표면에 엉뚱한 자리를 물려주지 않는다", () => {
    const { $ } = page();
    vi.useFakeTimers();
    try {
      $("menu1").click();
      vi.advanceTimersByTime(1500);
      const anchor = captureAnchor(document.body);
      expect(anchor.row).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("focusOpener — 숨긴 단추 · 곧 지워질 자리", () => {
  it("연 자리가 숨긴 트레이(aria-hidden) 안이면 줄의 보이는 단추로", () => {
    const { $ } = page();
    $("row1").insertAdjacentHTML(
      "afterbegin",
      '<div aria-hidden="true"><button id="tray1" tabindex="-1">삭제</button></div>',
    );
    focusOpener(null, captureAnchor($("tray1")));
    expect(document.activeElement).toBe($("menu1"));
  });

  it("둔 자리(줄)가 닫힌 뒤 지워지면 목록 머리로 옮긴다", async () => {
    const { $ } = page();
    focusOpener(null, captureAnchor($("menu1")));
    expect(document.activeElement).toBe($("menu1"));
    $("row1").remove();
    await new Promise((r) => setTimeout(r, 0));
    expect(document.activeElement).toBe($("head"));
  });

  it("사용자가 다른 곳으로 옮긴 뒤에 지워지면 따라가지 않는다", async () => {
    const { $ } = page();
    focusOpener(null, captureAnchor($("menu1")));
    $("menu2").focus();
    $("row1").remove();
    await new Promise((r) => setTimeout(r, 0));
    expect(document.activeElement).toBe($("menu2"));
  });
});

// 상세 ⋮ → 삭제 → [삭제] 가 확인창을 닫으며 화면까지 떠났다(뒤로) — 확인창의 둘레는 모두 상세 안이라 남은 게 없다.
// 돌아온 화면이 누른 줄로 초점을 돌려놓은 뒤면 확인창의 닫힌 뒤 초점(100ms 뒤)이 그것을 main 으로 덮지 않는다(QA 12-30)
describe("focusOpener — 둘레가 모두 사라졌고 초점이 본문 안 살아 있는 자리에 있으면 그대로", () => {
  it("본문 안 줄에 초점이 있으면 main 으로 옮기지 않는다", () => {
    const { $ } = page();
    const gone = document.createElement("button");
    document.body.appendChild(gone);
    const anchor = captureAnchor(gone);
    gone.remove();
    $("menu2").focus();
    focusOpener(gone, anchor);
    expect(document.activeElement).toBe($("menu2"));
  });

  it("초점이 body 면 예전처럼 main", () => {
    page();
    const gone = document.createElement("button");
    document.body.appendChild(gone);
    const anchor = captureAnchor(gone);
    gone.remove();
    focusOpener(gone, anchor);
    expect(document.activeElement).toBe(document.querySelector("main"));
  });
});

describe("focusKeepingPlace — 돌려놓은 자리가 곧 지워지면 줄 → 목록 머리 → main", () => {
  it("줄이 빠지면 목록 머리로", async () => {
    const { $ } = page();
    expect(focusKeepingPlace($("menu2"))).toBe(true);
    expect(document.activeElement).toBe($("menu2"));
    $("row2").remove();
    await Promise.resolve();
    expect(document.activeElement).toBe($("head"));
  });

  it("목록째 사라지면 main", async () => {
    const { $ } = page();
    focusKeepingPlace($("menu2"));
    document.querySelector("section")!.remove();
    await Promise.resolve();
    expect(document.activeElement).toBe(document.querySelector("main"));
  });

  it("사용자가 다른 곳으로 옮기면 그만 본다", async () => {
    const { $ } = page();
    focusKeepingPlace($("menu2"));
    $("menu1").focus();
    $("row2").remove();
    await Promise.resolve();
    expect(document.activeElement).toBe($("menu1"));
  });
});
