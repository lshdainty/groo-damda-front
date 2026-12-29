// 폰 그날 시트에서 일정을 누르면 상세가 바로 닫혀 버리던 회귀(09-1, 2026-10-30)의 원인을 잠근다.
//
// 시트(ds `useBackClose`)가 닫히며 쌓아 둔 히스토리 칸을 마이크로태스크에서 `history.go(-1)` 로 되돌린다. 같은 커밋에서 상세가 자기 칸을
// `pushState` 로 쌓으면(effect 가 마이크로태스크보다 먼저 돈다) 그 `go(-1)` 이 지우는 칸은 시트의 것이 아니라 상세의 것이 되고,
// 거기서 난 `popstate` 를 **옛 `useBackClose`(shared/lib/groo)** 는 "뒤로 가기 = 상세 닫기" 로 읽는다. ds `useBackClose` 는 자기가 부른
// `go` 의 `popstate` 를 세어 건너뛰므로(selfPops) 읽지 않는다.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";

import { useBackClose as dsBackClose } from "@/shared/ds/overlay";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;
let closedDetail = 0;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.history.replaceState(null, "");
  closedDetail = 0;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function Screen() {
  const [sheet, setSheet] = useState(true);
  const [detail, setDetail] = useState(false);
  // 그날 시트 — ds Bottom Sheet 가 하는 일
  dsBackClose(sheet, () => setSheet(false));
  // 상세 Drawer 의 뒤로 가기
  const close = () => {
    closedDetail++;
    setDetail(false);
  };
  dsBackClose(detail, () => close());
  return (
    <button
      onClick={() => {
        // 일정 줄을 누르면: 시트를 닫고 같은 순간 상세를 연다(CalendarMobile 의 onTapEvent)
        setSheet(false);
        setDetail(true);
      }}
    >
      tap
    </button>
  );
}

const run = async () => {
  // 시트가 되감은 history.go(-1) 의 popstate 가 실제로 닿았는지 센다 — 닿기 전에 보면 "안 닫혔다" 가 빈 확인이 된다
  let pops = 0;
  const onPop = () => {
    pops += 1;
  };
  window.addEventListener("popstate", onPop);
  onTestFinished(() => window.removeEventListener("popstate", onPop));
  act(() => root.render(<Screen />));
  await act(async () => {
    container.querySelector("button")!.click();
  });
  // history.go 의 popstate 는 비동기다 — 닿을 때까지 기다린다(같은 디스패치에서 상세의 useBackClose 도 이미 그것을 받았다)
  await waitUntil(() => pops > 0);
  expect(pops).toBe(1);
};

describe("그날 시트 → 상세", () => {
  // 옛 `useBackClose`(shared/lib/groo)는 이 되감기의 popstate 를 "상세 닫기" 로 읽어 상세가 바로 닫혔다 — 그 훅은 걷었다(같은 회귀가 확인창에서도 났다)
  it("ds useBackClose 는 자기가 부른 되감기를 건너뛴다 — 상세가 열려 있다", async () => {
    await run();
    expect(closedDetail).toBe(0);
  });
});
