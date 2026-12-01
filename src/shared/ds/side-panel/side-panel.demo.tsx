import { useState } from "react";

import { Button } from "@/shared/ds/button";
import { DemoBlock, DemoRow } from "@/shared/ds/catalog/DemoKit";
import { ListItem } from "@/shared/ds/list";
import { OverlayStage } from "@/shared/ds/overlay/overlay-stage";

import {
  SidePanel,
  SidePanelBody,
  SidePanelContent,
  SidePanelFooter,
  SidePanelTrigger,
} from "./side-panel";

type Size = "small" | "medium" | "large";
type Fog = "off" | "on";
type State = "enabled" | "scrolled" | "pressed" | "focused";

// 무대 — 패널은 화면의 80% 를 넘지 않으니 폭 ÷ 0.8 보다 넓게(+ 무대 테두리 2). 높이는 본문이 넘치도록 넉넉히
const STAGE: Record<Size, { width: number; height: number }> = {
  small: { width: 642, height: 480 },
  medium: { width: 922, height: 480 },
  large: { width: 1222, height: 480 },
};

const ROWS = Array.from({ length: 16 }, (_, i) => `거래 ${i + 1}`);

// 본문을 위로 스크롤해 두기 — scrolled 견본이 머리 아래 선을 그리게
const scrollBody = (stage: HTMLElement) => {
  const body = stage.querySelector<HTMLElement>("[data-slot=side-panel-body]");
  if (body) body.scrollTop = 48;
};

function Stage({
  size,
  fog,
  state,
  children,
}: {
  size: Size;
  fog: Fog;
  state: State;
  children: (container: HTMLElement) => React.ReactNode;
}) {
  return (
    <OverlayStage
      spec="side-panel"
      combo={{ side: "right", size, scrollFog: fog }}
      state={state}
      {...STAGE[size]}
      pressTarget={
        state === "pressed" ? "[data-slot=side-panel-close]" : undefined
      }
      focusTarget="[data-slot=side-panel-close]"
      prepare={state === "scrolled" ? scrollBody : undefined}
    >
      {children}
    </OverlayStage>
  );
}

/** 조회 — 머리 닫기 버튼 + 바깥 누르기로 닫힘. 무대 안에서는 높이를 무대에 맞춘다(실제 화면은 화면 높이 전체) */
function View({
  size = "small",
  fog = "off",
  state = "enabled",
  footer = false,
}: {
  size?: Size;
  fog?: Fog;
  state?: State;
  footer?: boolean;
}) {
  return (
    <Stage size={size} fog={fog} state={state}>
      {(container) => (
        <SidePanel open modal={false} container={container}>
          <SidePanelContent
            title="거래 상세"
            description="이번 달 거래 내역이에요."
            size={size}
            className="h-full max-h-full"
          >
            <SidePanelBody scrollFog={fog === "on"}>
              <ul className="m-0 list-none p-0">
                {ROWS.map((r) => (
                  <ListItem key={r} title={r} detail="12,000원" />
                ))}
              </ul>
            </SidePanelBody>
            {footer && (
              <SidePanelFooter>
                <Button variant="neutralWeak">닫기</Button>
                <Button>저장</Button>
              </SidePanelFooter>
            )}
          </SidePanelContent>
        </SidePanel>
      )}
    </Stage>
  );
}

/** 직접 열어 보기 — 진짜 모달이다(초점 가둠 · Esc · 바깥 누르기 · 닫으면 연 버튼으로 초점). 다크 판에서도 그 판의 색으로 뜨게 판 안에 띄운다 */
function Try() {
  const [place, setPlace] = useState<HTMLDivElement | null>(null);
  return (
    <div ref={setPlace} className="flex flex-wrap gap-x2">
      <SidePanel container={place}>
        <SidePanelTrigger asChild>
          <Button variant="neutralWeak" size="small">
            small 열기
          </Button>
        </SidePanelTrigger>
        <SidePanelContent title="거래 상세" size="small">
          <SidePanelBody scrollFog>
            <ul className="m-0 list-none p-0">
              {ROWS.map((r) => (
                <ListItem key={r} title={r} detail="12,000원" />
              ))}
            </ul>
          </SidePanelBody>
        </SidePanelContent>
      </SidePanel>
    </div>
  );
}

/** 카탈로그(/dev/ds) — 오른쪽 패널 크기(small · medium · large) × 끝 흐림 × 상태(스크롤 · 누름 · 초점), 바닥, 직접 열어 보기 */
export const SidePanelDemo = () => (
  <div className="flex flex-col gap-x6 overflow-x-auto">
    <DemoBlock title="크기 — 오른쪽 패널 small 480 · medium 720(기본) · large 960">
      <DemoRow label="small">
        <View size="small" />
      </DemoRow>
      <DemoRow label="medium">
        <View size="medium" />
      </DemoRow>
      <DemoRow label="large">
        <View size="large" />
      </DemoRow>
    </DemoBlock>
    <DemoBlock title="끝 흐림 · 바닥 — 넘칠 수 있는 본문은 위 20 · 아래 80 이 늘 흐리다 · 바닥은 오른쪽 정렬 Button small">
      <DemoRow label="fog">
        <View fog="on" />
      </DemoRow>
      <DemoRow label="footer">
        <View footer />
      </DemoRow>
    </DemoBlock>
    <DemoBlock title="상태 — 본문이 위로 스크롤되면 머리 아래 1px 선 · 닫기 버튼 누름 · 키보드 초점">
      <DemoRow label="scrolled">
        <View state="scrolled" />
      </DemoRow>
      <DemoRow label="pressed">
        <View state="pressed" />
      </DemoRow>
      <DemoRow label="focused">
        <View state="focused" />
      </DemoRow>
    </DemoBlock>
    <DemoBlock title="직접 열어 보기 — Esc · 바깥 누르기 · 닫기 버튼으로 닫히고 초점은 연 버튼으로 돌아온다">
      <DemoRow label="패널">
        <Try />
      </DemoRow>
    </DemoBlock>
  </div>
);
