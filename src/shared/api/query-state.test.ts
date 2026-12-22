import { describe, expect, it } from "vitest";
import { loadFailed, loadFailure, retryingFailure } from "./query-state";

/** react-query 결과 모양 — 붙은 뒤 받기 없음 · 쉬는 중이 기본 */
const q = (o: {
  data?: unknown;
  isError?: boolean;
  isFetching?: boolean;
  isFetchedAfterMount?: boolean;
}) => ({
  isError: false,
  isFetching: false,
  isFetchedAfterMount: false,
  ...o,
});

describe("loadFailed — 처음 불러오기 실패만 실패 자리", () => {
  it("값이 없고 실패면 참", () => {
    expect(loadFailed(q({ isError: true, isFetchedAfterMount: true }))).toBe(
      true,
    );
  });
  it("받아 둔 값이 있으면 다시 받다 실패해도 거짓 — 내용을 그대로 둔다", () => {
    expect(loadFailed(q({ isError: true, data: [] }))).toBe(false);
    expect(loadFailed(q({ isError: true, data: null }))).toBe(false);
    expect(loadFailed(q({ isError: true, data: 0 }))).toBe(false);
  });
  it("실패가 아니면 거짓", () => {
    expect(loadFailed(q({}))).toBe(false);
  });
});

describe("실패 자리에서 다시 받는 동안 — 실패 그대로 + 버튼 로딩(skeleton.md)", () => {
  // react-query 는 값 없는 질의를 다시 부르면 status pending · error null 로 되돌린다 — isError 가 꺼진다
  const retrying = q({ isFetching: true, isFetchedAfterMount: true });
  it("붙은 뒤 실패했고 지금 다시 받으면 실패 자리 그대로 · 다시 받는 중", () => {
    expect(loadFailed(retrying)).toBe(true);
    expect(retryingFailure(retrying)).toBe(true);
  });
  it("처음 받는 중(붙은 뒤 받기가 끝난 적 없음)은 실패가 아니다 — 스켈레톤", () => {
    const first = q({ isFetching: true });
    expect(loadFailed(first)).toBe(false);
    expect(retryingFailure(first)).toBe(false);
  });
  it("값이 있는 채 다시 받기는 실패 자리가 아니다", () => {
    const refresh = q({
      data: [],
      isFetching: true,
      isFetchedAfterMount: true,
    });
    expect(loadFailed(refresh)).toBe(false);
    expect(retryingFailure(refresh)).toBe(false);
  });
  it("실패한 채 쉬면 다시 받는 중이 아니다 — 로딩이 끝난다", () => {
    expect(
      retryingFailure(q({ isError: true, isFetchedAfterMount: true })),
    ).toBe(false);
  });
  it("값이 빠진 목(mock)도 거짓을 돌려준다(undefined 가 아니다)", () => {
    expect(loadFailed({ isError: false } as never)).toBe(false);
    expect(retryingFailure({ isError: false } as never)).toBe(false);
  });
});

describe("loadFailure — 실패 자리 하나가 맡는 질의들", () => {
  const refetch = () => {
    let n = 0;
    return Object.assign(
      async () => {
        n += 1;
      },
      { calls: () => n },
    );
  };
  it("하나라도 실패면 failed, 다시 시도는 실패한 것만 다시 부른다", () => {
    const a = {
      ...q({ isError: true, isFetchedAfterMount: true }),
      refetch: refetch(),
    };
    const b = { ...q({ data: [] }), refetch: refetch() };
    const f = loadFailure([a, b]);
    expect(f.failed).toBe(true);
    expect(f.retrying).toBe(false);
    f.retry();
    expect(a.refetch.calls()).toBe(1);
    expect(b.refetch.calls()).toBe(0);
  });
  it("그 가운데 하나가 다시 받는 중이면 retrying", () => {
    const a = {
      ...q({ isFetching: true, isFetchedAfterMount: true }),
      refetch: refetch(),
    };
    const b = {
      ...q({ isError: true, isFetchedAfterMount: true }),
      refetch: refetch(),
    };
    const f = loadFailure([a, b]);
    expect(f.failed).toBe(true);
    expect(f.retrying).toBe(true);
  });
  it("질의 하나도 받는다", () => {
    const a = {
      ...q({ isError: true, isFetchedAfterMount: true }),
      refetch: refetch(),
    };
    loadFailure(a).retry();
    expect(a.refetch.calls()).toBe(1);
  });
});
