import { describe, expect, it } from "vitest";

import { isHardError, isUnsupported } from "./query-state";

/** 받기가 끝난 질의 — 실패 판정이 읽는 나머지 상태(받는 중 아님 · 붙은 뒤 받음) */
const settled = { isFetching: false, isFetchedAfterMount: true };

describe("isHardError — 값이 하나도 없을 때만 실패 화면", () => {
  it("실패 + 값 없음 → 실패", () => {
    expect(isHardError({ ...settled, isError: true, data: undefined })).toBe(
      true,
    );
  });
  it("실패 + 받아 둔 값 있음(폴링 한 번 실패) → 실패 아님", () => {
    expect(isHardError({ ...settled, isError: true, data: { a: 1 } })).toBe(
      false,
    );
  });
  it("빈 목록 · 0 · null 도 '받아 둔 값' 이다", () => {
    expect(isHardError({ ...settled, isError: true, data: [] })).toBe(false);
    expect(isHardError({ ...settled, isError: true, data: 0 })).toBe(false);
    expect(isHardError({ ...settled, isError: true, data: null })).toBe(false);
  });
  it("실패에서 다시 받는 동안도 실패 — 스켈레톤으로 가지 않는다", () => {
    expect(
      isHardError({
        isError: false,
        data: undefined,
        isFetching: true,
        isFetchedAfterMount: true,
      }),
    ).toBe(true);
  });
  it("성공 → 실패 아님", () => {
    expect(isHardError({ ...settled, isError: false, data: undefined })).toBe(
      false,
    );
  });
});

describe("isUnsupported — 증권사가 주지 않는 기능(409 SEC_013)", () => {
  const err = (status: number, code: string) => ({
    response: { status, data: { code } },
  });
  it("409 SEC_013 이고 값이 없으면 참", () => {
    expect(isUnsupported({ isError: true, error: err(409, "SEC_013") })).toBe(
      true,
    );
  });
  it("다른 409 · 다른 상태 · 망 오류는 실패이지 미지원이 아니다", () => {
    expect(isUnsupported({ isError: true, error: err(409, "SEC_011") })).toBe(
      false,
    );
    expect(isUnsupported({ isError: true, error: err(502, "SEC_013") })).toBe(
      false,
    );
    expect(isUnsupported({ isError: true, error: new Error("net") })).toBe(
      false,
    );
  });
  it("받아 둔 값이 있거나 성공이면 거짓", () => {
    expect(
      isUnsupported({ isError: true, data: [], error: err(409, "SEC_013") }),
    ).toBe(false);
    expect(isUnsupported({ isError: false })).toBe(false);
  });
});
