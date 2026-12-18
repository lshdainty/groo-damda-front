import { useId } from "react";
import { FileText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { List, ListItem } from "@/shared/ds/list";
import { cn } from "@/shared/lib/cn";
import {
  parseAnswerBlocks,
  type AnswerSpan,
  type AssistantSource,
} from "@/features/assistant";

/*
 * 답 글 — 판정 뒤의 글 그대로를 문단 · 글머리 · 굵게로만 그린다(앱과 같은 해석기). **글자로만** — HTML 로 해석하지 않고
 * (dangerouslySetInnerHTML 없음 · React 가 글자로 넣는다) 주소를 링크로 만들지 않는다. `[1]` 같은 근거 번호도 글 그대로다.
 * 글은 article-note(14 / 22). blocked · refused(정해 둔 거절 문장)는 흐린 글(fg-neutral-muted)이다.
 */

function Spans({ spans }: { spans: AnswerSpan[] }) {
  return (
    <>
      {spans.map((s, i) =>
        s.bold ? (
          <strong key={i} className="font-bold">
            {s.text}
          </strong>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

export function AnswerText({
  text,
  muted = false,
}: {
  text: string;
  muted?: boolean;
}) {
  const blocks = parseAnswerBlocks(text);
  return (
    <div
      data-slot="assistant-answer"
      className={cn(
        "flex flex-col gap-x2 text-article-note break-keep [overflow-wrap:anywhere] whitespace-pre-wrap",
        muted ? "text-fg-neutral-muted" : "text-fg-neutral",
      )}
    >
      {blocks.map((b, i) =>
        b.kind === "paragraph" ? (
          <p key={i} className="m-0">
            <Spans spans={b.spans} />
          </p>
        ) : (
          <ul key={i} className="m-0 flex list-disc flex-col pl-x5">
            {b.items.map((item, j) => (
              <li key={j}>
                <Spans spans={item} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

/**
 * 근거 — 이름 "근거" 아래 List 줄(앞 문서 아이콘 · 제목 `[n] 제목` · 설명에 출처). **줄은 누를 수 없다** — 버튼 · 링크가 아니고
 * 초점 순서에 들지 않는다. 비면 그리지 않는다. 제목 · 출처는 글자로만 그린다.
 */
export function AnswerSources({ sources }: { sources: AssistantSource[] }) {
  const { t } = useTranslation("assistant");
  // 목록의 이름은 바로 위 이름 "근거" — 같은 글을 aria-label 로 두 번 두지 않는다(list.md ARIA)
  const nameId = useId();
  if (sources.length === 0) return null;
  return (
    <div data-slot="assistant-sources" className="flex flex-col gap-x1">
      <span id={nameId} className="text-t2 font-medium text-fg-neutral-subtle">
        {t("chat.sources")}
      </span>
      <List aria-labelledby={nameId}>
        {sources.map((s) => (
          <ListItem
            key={s.n}
            className="[&_[data-slot=list-content]]:px-0"
            prefix={<FileText aria-hidden />}
            title={`[${s.n}] ${s.title}`}
            detail={s.from !== "" ? s.from : undefined}
          />
        ))}
      </List>
    </div>
  );
}
