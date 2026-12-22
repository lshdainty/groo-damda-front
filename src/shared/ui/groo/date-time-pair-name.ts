// 날짜 칸 · 시각 칸 짝의 칸 이름 — 까닭은 date-time-pair.tsx 머리(컴포넌트 파일은 컴포넌트만 내보낸다 — 빠른 새로 고침)
export function pairFieldName(id: string, name: string, value: string) {
  return {
    id,
    "aria-labelledby": id,
    "aria-label": `${name}, ${value}`,
  } as const;
}
