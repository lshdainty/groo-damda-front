import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { cn } from "@/shared/lib/cn";
import { useBodyScroll } from "@/shared/ds/dialog/use-body-scroll";
import { useDsText } from "@/shared/ds/i18n";
import {
  captureAnchor,
  focusOpener,
  mergeRefs,
  useInertWhileClosing,
  useOpenState,
  withButtonSize,
  type FocusAnchor,
  type OpenChange,
  useRevealKeyboardFocus,
} from "@/shared/ds/overlay";
import { useScrollFog } from "@/shared/ds/scroll-fog";
import { SnackbarAvoidOverlap } from "@/shared/ds/snackbar";

import {
  SIDE_PANEL_BODY,
  SIDE_PANEL_BODY_FOG,
  SIDE_PANEL_BODY_PLAIN,
  SIDE_PANEL_CLOSE,
  SIDE_PANEL_CONTENT,
  SIDE_PANEL_DESCRIPTION,
  SIDE_PANEL_FOOTER,
  SIDE_PANEL_HEADER,
  SIDE_PANEL_HEADER_WITH_CLOSE,
  SIDE_PANEL_OVERLAY,
  SIDE_PANEL_SIZE,
  SIDE_PANEL_TITLE,
} from "./side-panel-variants";

/*
 * Groo Side Panel — 수치 원본은 groo-design specs/components/side-panel.yaml(값은 src/shared/ds/spec/side-panel.json).
 * groo-design recipes/shadcn/components/ui/side-panel.tsx 를 첫 판으로 가져왔다(모양은 side-panel-variants.ts). Radix Dialog 위에 짰다.
 *
 *   SidePanel          화면 오른쪽에서 미끄러져 나오는 모달 — open · defaultOpen · onOpenChange
 *   SidePanelTrigger   여는 버튼(asChild) — 닫으면 초점이 여기로 돌아온다
 *   SidePanelContent   패널 — size "small" 480 · "medium" 720(기본) · "large" 960, title(필수) · description(있을 때만) ·
 *                      showCloseButton(기본 켬)
 *   SidePanelBody      본문 — 이 안에서만 스크롤, 위로 스크롤되면 머리 아래 1px 선. scrollFog 면 끝 흐림(Scroll Fog overlayBody)
 *   SidePanelFooter    바닥 — 오른쪽 정렬, 사이 8. Button small 36 을 크기를 주지 않은 바로 아래 자식에 넣는다.
 *                      바로 위가 끝 흐림 없는 본문이면 바닥 위 16 을 본문 아래 안쪽 4 + 바닥 12 로 나눈다(마지막 줄 초점 고리가
 *                      잘리지 않게). 끝 흐림 없는 본문은 바닥이 있든 없든 스크롤 여유 아래 4(groo-design#279)
 *
 * 1280 이상의 보조 작업 패널이다 — 1280 미만에서는 같은 내용을 Bottom Sheet 로 띄운다(쓰는 쪽이 useWideSurface 로 고른다).
 *
 * 닫는 길: 닫기 버튼 · Esc · 바깥(딤) 누르기. 열면 초점은 패널(컨테이너)로 가고 열린 동안 패널 안을 돈다(Radix 가 가둔다).
 * 닫으면 연 자리(트리거, 없으면 열 때 초점이 있던 곳 → 그 줄 → 목록 머리 → main)로 돌아간다 — 닫히는 동안 다른 곳으로 초점을 옮겼으면
 * 그대로 둔다. 뒤 화면은 보조 기술에서 숨기고 스크롤을 잠근다(Radix). role="dialog" + aria-modal, 제목 aria-labelledby ·
 * 설명 aria-describedby(있을 때만).
 *
 * 레시피에서 이 레포가 바꾼 것 —
 *   - 이번에 쓰는 오른쪽 패널만 옮겼다. 왼쪽 서랍(768 미만의 주 메뉴 — 이 레포는 하단 탭 바다) · 입력 폼(form · dirty 의 떠나기 확인) ·
 *     손가락 끌기 · 1280 미만의 뒤로 가기 닫기는 쓰는 자리가 생길 때 레시피에서 더 옮긴다.
 *   - 띄울 자리 `container` 와 `modal`(기본 켬)을 Dialog 와 같이 더했다 — 카탈로그의 다크 판 · 여러 장을 한 화면에 여는 무대용이다.
 *     modal={false} 는 카탈로그 전용이고 앱 화면은 쓰지 않는다.
 *   - 작은 도구(mergeRefs · useOpenState · withButtonSize · focusOpener)는 overlay 폴더의 것을 쓴다(Dialog · Bottom Sheet 와 같다).
 *   - 머리 아래 선 색을 --side-panel-divider 이름표로 달았다(값은 stroke-neutral-subtle 그대로) — 검사기가 색을 읽는 자리.
 *   - 닫기 이름은 ds 문구("닫기" · "Close")다.
 */

type PanelContextValue = {
  contentRef: React.RefObject<HTMLDivElement | null>;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  container: HTMLElement | null | undefined;
  modal: boolean;
};
const PanelContext = React.createContext<PanelContextValue | null>(null);

export interface SidePanelProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: OpenChange;
  /** 띄울 자리 — 기본 document.body. 다크가 문서가 아니라 하위 요소에 걸린 곳(카탈로그의 다크 판)에서 그 안의 요소로 */
  container?: HTMLElement | null;
  /** false 면 모달 부작용(초점 가둠 · 바깥 비활성 · 뒤 화면 숨김 · 스크롤 잠금)을 끈다 — 카탈로그 전용 */
  modal?: boolean;
  children?: React.ReactNode;
}

function SidePanel({
  open: openProp,
  defaultOpen,
  onOpenChange,
  container,
  modal = true,
  children,
}: SidePanelProps) {
  const [open, setOpen] = useOpenState(openProp, defaultOpen, onOpenChange);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  // 사라지는 동안 뒤 화면을 막지 않는다(따닥의 두 번째 탭만 삼킨다 — overlay/closing-surface.ts)
  useInertWhileClosing(open && modal);
  const value: PanelContextValue = {
    contentRef,
    triggerRef,
    container,
    modal,
  };
  return (
    <PanelContext.Provider value={value}>
      <DialogPrimitive.Root open={open} modal={modal} onOpenChange={setOpen}>
        {children}
      </DialogPrimitive.Root>
    </PanelContext.Provider>
  );
}
SidePanel.displayName = "SidePanel";

const SidePanelTrigger = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Trigger>
>((props, ref) => {
  const ctx = React.useContext(PanelContext);
  return (
    <DialogPrimitive.Trigger
      ref={mergeRefs(ref, ctx?.triggerRef)}
      data-slot="side-panel-trigger"
      {...props}
    />
  );
});
SidePanelTrigger.displayName = "SidePanelTrigger";

export interface SidePanelContentProps extends Omit<
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>,
  "title"
> {
  /** 제목 — 무엇을 하는 패널인지(늘 있다) */
  title: React.ReactNode;
  /** 설명 — 덧붙일 말이 있을 때만 한 문장 */
  description?: React.ReactNode;
  /** 폭 — small 480 · medium 720(기본) · large 960 */
  size?: keyof typeof SIDE_PANEL_SIZE;
  /** 머리 닫기 버튼(기본 켬) */
  showCloseButton?: boolean;
}

const SidePanelContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  SidePanelContentProps
>(
  (
    {
      title,
      description,
      size = "medium",
      showCloseButton = true,
      className,
      children,
      onOpenAutoFocus,
      onCloseAutoFocus,
      ...props
    },
    ref,
  ) => {
    const dsT = useDsText();
    const ctx = React.useContext(PanelContext);
    const own = React.useRef<HTMLDivElement>(null);
    const openerRef = React.useRef<FocusAnchor | null>(null);
    return (
      <DialogPrimitive.Portal container={ctx?.container}>
        {ctx?.modal === false ? (
          <div
            data-slot="side-panel-overlay"
            data-state="open"
            className={SIDE_PANEL_OVERLAY}
          />
        ) : (
          <DialogPrimitive.Overlay
            data-slot="side-panel-overlay"
            className={SIDE_PANEL_OVERLAY}
          />
        )}
        <DialogPrimitive.Content
          ref={mergeRefs(ref, own, ctx?.contentRef)}
          data-slot="side-panel-content"
          data-side="right"
          data-size={size}
          aria-modal="true"
          {...(description == null ? { "aria-describedby": undefined } : null)}
          className={cn(SIDE_PANEL_CONTENT, SIDE_PANEL_SIZE[size], className)}
          // 처음 초점은 패널 — Radix 기본(첫 칸)을 쓰지 않는다
          onOpenAutoFocus={(e) => {
            openerRef.current = captureAnchor(
              document.activeElement,
              own.current,
            );
            onOpenAutoFocus?.(e);
            if (e.defaultPrevented) return;
            e.preventDefault();
            own.current?.focus({ preventScroll: true });
          }}
          // 닫힌 뒤 — 닫히는 동안 다른 곳(새 화면의 제목)으로 초점을 옮겼으면 그대로, 아니면 연 자리로
          onCloseAutoFocus={(e) => {
            onCloseAutoFocus?.(e);
            if (e.defaultPrevented) return;
            e.preventDefault();
            const active = document.activeElement;
            if (
              active &&
              active !== document.body &&
              !own.current?.contains(active)
            )
              return;
            focusOpener(ctx?.triggerRef.current ?? null, openerRef.current);
          }}
          {...props}
        >
          <div
            data-slot="side-panel-header"
            className={cn(
              SIDE_PANEL_HEADER,
              showCloseButton && SIDE_PANEL_HEADER_WITH_CLOSE,
            )}
          >
            <DialogPrimitive.Title
              data-slot="side-panel-title"
              className={SIDE_PANEL_TITLE}
            >
              {title}
            </DialogPrimitive.Title>
            {description != null && (
              <DialogPrimitive.Description
                data-slot="side-panel-description"
                className={SIDE_PANEL_DESCRIPTION}
              >
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          {showCloseButton && (
            <DialogPrimitive.Close
              aria-label={dsT("common.close")}
              data-slot="side-panel-close"
              className={SIDE_PANEL_CLOSE}
            >
              <X aria-hidden strokeWidth={2} />
            </DialogPrimitive.Close>
          )}
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    );
  },
);
SidePanelContent.displayName = "SidePanelContent";

export interface SidePanelBodyProps extends React.HTMLAttributes<HTMLDivElement> {
  /** 끝 흐림(Scroll Fog overlayBody — 위 20 · 아래 80, 늘 켜짐) — 넘칠 수 있는 본문(목록 · 긴 폼)에만 */
  scrollFog?: boolean;
}

const SidePanelBody = React.forwardRef<HTMLDivElement, SidePanelBodyProps>(
  ({ scrollFog = false, className, ...props }, ref) => {
    const own = React.useRef<HTMLDivElement>(null);
    useBodyScroll(own);
    useScrollFog(own, scrollFog ? "overlayBody" : null);
    // 키보드로 옮긴 초점 칸(처음 ↔ 끝 넘김 포함)을 본문 안에 드러낸다
    useRevealKeyboardFocus(own);
    return (
      <div
        ref={mergeRefs(ref, own)}
        data-slot="side-panel-body"
        data-scroll-fog={scrollFog ? "overlayBody" : undefined}
        className={cn(
          SIDE_PANEL_BODY,
          scrollFog ? SIDE_PANEL_BODY_FOG : SIDE_PANEL_BODY_PLAIN,
          className,
        )}
        {...props}
      />
    );
  },
);
SidePanelBody.displayName = "SidePanelBody";

const SidePanelFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, children, ...props }, ref) => (
  <div
    ref={ref}
    data-slot="side-panel-footer"
    className={cn(SIDE_PANEL_FOOTER, className)}
    {...props}
  >
    {/* 스낵바는 바닥 버튼 위 8 에 뜬다 — 버튼마다 감싼다(시트 바닥과 같다) */}
    {React.Children.map(withButtonSize(children, "small"), (child) =>
      React.isValidElement(child) ? (
        <SnackbarAvoidOverlap>{child}</SnackbarAvoidOverlap>
      ) : (
        child
      ),
    )}
  </div>
));
SidePanelFooter.displayName = "SidePanelFooter";

export {
  SidePanel,
  SidePanelBody,
  SidePanelContent,
  SidePanelFooter,
  SidePanelTrigger,
};
