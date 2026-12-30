// 새 일정이 처음 고르는 캘린더 — 내 일정이 남의 캘린더에 들어가지 않는다.
import { describe, expect, it } from "vitest";

import { canWriteCalendar, pickDefaultCalendar } from "./default-calendar";
import type { UserCalendar } from "../model/types";

const cal = (
  rowId: number,
  over: Partial<UserCalendar> = {},
): UserCalendar => ({
  rowId,
  ownerRowId: 1,
  ownerName: "나",
  calendarName: `캘린더 ${rowId}`,
  color: "#2c70bf",
  sortOrder: 0,
  isDefault: false,
  isVisible: true,
  inviteCode: null,
  isShared: false,
  isOwner: true,
  myRole: "OWNER",
  memberCount: 1,
  ...over,
});
const theirs = (rowId: number, myRole: "EDIT" | "READ") =>
  cal(rowId, { isDefault: true, isShared: true, isOwner: false, myRole });

const myDefault = cal(1, { isDefault: true });
const mine = cal(3);
const theirsEdit = theirs(12, "EDIT");
const theirsRead = theirs(13, "READ");

describe("pickDefaultCalendar", () => {
  it("상대의 기본 캘린더가 앞이어도 내 기본 캘린더 — 목록 차례와 상관없다", () => {
    expect(pickDefaultCalendar([theirsEdit, mine, myDefault])).toBe(myDefault);
    expect(pickDefaultCalendar([theirsRead, mine, myDefault])).toBe(myDefault);
    expect(pickDefaultCalendar([mine, myDefault, theirsEdit])).toBe(myDefault);
  });

  it("내 기본이 없으면 내가 주인인 캘린더, 그다음 쓸 수 있는 캘린더", () => {
    expect(pickDefaultCalendar([theirsRead, theirsEdit, mine])).toBe(mine);
    expect(pickDefaultCalendar([theirsRead, theirsEdit])).toBe(theirsEdit);
  });

  it("읽기 전용만 있거나 비었으면 아무것도 고르지 않는다", () => {
    expect(pickDefaultCalendar([theirsRead])).toBeUndefined();
    expect(pickDefaultCalendar([])).toBeUndefined();
  });
});

describe("canWriteCalendar", () => {
  it("OWNER · EDIT 만 쓸 수 있다 — 모르면 아니다", () => {
    expect(canWriteCalendar("OWNER")).toBe(true);
    expect(canWriteCalendar("EDIT")).toBe(true);
    expect(canWriteCalendar("READ")).toBe(false);
    expect(canWriteCalendar(undefined)).toBe(false);
  });
});
