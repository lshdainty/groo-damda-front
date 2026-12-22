import type { HTMLAttributes } from "react";

import { useFieldGroup } from "@/shared/ds/field";

/*
 * 날짜 칸 · 시각 칸 짝(groo-design #336 time-picker.md 접근성 "날짜 칸 · 시각 칸 짝").
 *
 *   DateTimePairGroup  두 칸을 감싼 role="group" — Field 안에 두면 보이는 Field 라벨("거래 일시" · "시작")이 묶음의 이름이다
 *                      (aria-labelledby. 라벨은 <label for> 가 아니라 <span> 이 된다 — Field 의 묶음 규칙)
 *   pairFieldName      칸 하나의 이름(date-time-pair-name.ts) — 칸 종류와 값을 이은 "날짜, 12월 22일 (화)" · "시각, 오후 1:35".
 *                      한 폼에 짝이 여럿이면 종류 앞에 짝 라벨을 붙여 넘긴다("시작 날짜" · "종료 시각"). 날짜 줄의 조각과 같은 꼴이다
 *
 * Input Button 은 aria-label 뒤에 값을 이어 읽는다(aria-labelledby = 자기 + 값). 짝의 이름은 쉼표까지 정해진 글이라 값까지
 * 담은 aria-label 을 주고 aria-labelledby 는 자기 하나만 가리킨다 — 값이 두 번 읽히지 않는다. id 를 칸마다 따로 주는 것은
 * 한 Field 안에 칸이 둘이라서다(안 주면 둘 다 Field 의 칸 id 를 받아 id 가 겹친다).
 */

export function DateTimePairGroup(props: HTMLAttributes<HTMLDivElement>) {
  const group = useFieldGroup({});
  return <div role="group" {...props} {...group} />;
}
