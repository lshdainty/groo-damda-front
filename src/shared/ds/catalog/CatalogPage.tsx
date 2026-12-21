import { Suspense, type ReactNode } from "react";

import { joinMeta } from "@/shared/ds/i18n";

import type { DsEntry } from "./registry";
import { DS_FAMILIES, DS_ROLE_SWATCHES } from "./registry";

/**
 * 컴포넌트 라이브러리 카탈로그 — 개발 전용(/dev/ds). 운영 빌드에는 들어가지 않는다(app/router).
 *
 * 먼저 다 만들고 화면은 나중에 옮기므로(2026-10-06 결정), 새 컴포넌트를 쓰는 화면이 아직 없다.
 * 만든 것을 볼 자리가 여기다 — 스펙의 변형 · 크기 · 상태를 라이트 · 다크 판에 나란히 그린다.
 * 다크 판은 하위 요소에 .dark 를 단다 — groo-tokens.css 의 다크 블록이 그 아래 역할 색을 다크 값으로 바꾼다.
 * 개발 도구라 글은 i18n 을 거치지 않는다.
 *
 * ?spec=<이름>[,<이름>…] 를 주면 그 데모만 그린다(머리 · 묶음 · 역할 색 없이, &mode=light|dark 면 그 판만) — 검사기(npm run ds:check)가 데모를 하나씩
 * 따로 띄워 잰다. 데모 전부(견본 3천여 개)를 한 쪽에 그리면 스타일 · 배치 다시 계산이 문서 전체에 걸려 첫 그리기만 수 분이
 * 걸리고 견본 하나를 잴 때마다 느려진다. 데모가 다 그려지면 data-ds-demo-ready 를 단다.
 */

const specIndex = import.meta.glob<{
  design: { file: string; sha256: string };
}>("../spec/index.json", { eager: true, import: "default" });
const design = Object.values(specIndex)[0]?.design;

const builtCount = DS_FAMILIES.flatMap((f) => f.entries).filter(
  (e) => e.demo,
).length;
const totalCount = DS_FAMILIES.flatMap((f) => f.entries).length;

type Mode = "light" | "dark";

/**
 * 라이트 · 다크 판 — 같은 내용을 두 모드로. only 를 주면 그 판만 그린다(검사기가 판마다 따로 띄워 함께 잰다) — 칸 나눔은
 * 그대로 두어 판 폭이 같다
 */
const ModePanels = ({
  children,
  only,
}: {
  children: ReactNode;
  only?: Mode;
}) => (
  <div className="grid grid-cols-1 gap-x3 lg:grid-cols-2">
    {only !== "dark" && (
      <div className="rounded-r3 border border-stroke-neutral-subtle bg-bg-layer-default p-x5 text-fg-neutral">
        <p className="mb-x3 text-t2 text-fg-neutral-subtle">라이트</p>
        {children}
      </div>
    )}
    {only !== "light" && (
      <div
        className="dark rounded-r3 border border-stroke-neutral-subtle bg-bg-layer-default p-x5 text-fg-neutral lg:col-start-2"
        data-theme="dark"
      >
        <p className="mb-x3 text-t2 text-fg-neutral-subtle">다크</p>
        {children}
      </div>
    )}
  </div>
);

const RoleSwatches = () => (
  <div className="flex flex-col gap-x4">
    {DS_ROLE_SWATCHES.map((group) => (
      <div key={group.group} className="flex flex-col gap-x2">
        <p className="text-t3 font-bold text-fg-neutral-muted">{group.group}</p>
        <div className="grid grid-cols-2 gap-x2 md:grid-cols-3">
          {group.names.map((name) => (
            <div key={name} className="flex items-center gap-x2 min-w-0">
              <span
                className="size-6 shrink-0 rounded-r1_5 border border-stroke-neutral-weak"
                style={{ background: `var(--color-${name})` }}
              />
              <span className="truncate text-t2 text-fg-neutral-muted">
                {name}
              </span>
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
);

/** 데모 한 칸 — 데모 모듈이 오면 라이트 · 다크 판에 그리고 다 왔다는 표시를 단다 */
const EntryDemo = ({ entry, mode }: { entry: DsEntry; mode?: Mode }) => {
  if (!entry.demo) {
    return (
      <p className="text-t4 text-fg-neutral-subtle">
        아직 만들지 않았다 — 스펙 specs/components/{entry.spec}.md
      </p>
    );
  }
  const Demo = entry.demo;
  return (
    <Suspense
      fallback={<p className="text-t4 text-fg-neutral-subtle">불러오는 중</p>}
    >
      <ModePanels only={mode}>
        <Demo />
      </ModePanels>
      <span hidden data-ds-demo-ready={entry.spec} />
    </Suspense>
  );
};

const query = () => new URLSearchParams(window.location.search);

/**
 * ?spec= 로 고른 데모만 — 검사기가 띄우는 쪽(&mode=light|dark 면 그 판만). 고른 이름 중 그릴 데모가 몇 개인지
 * data-ds-expect 로 알린다
 */
const OnlyPage = ({ only, mode }: { only: string[]; mode?: Mode }) => {
  const entries = DS_FAMILIES.flatMap((f) => f.entries).filter(
    (e) => e.demo && only.includes(e.spec),
  );
  return (
    <main
      className="flex min-h-screen flex-col gap-x12 bg-bg-layer-basement px-x6 py-x8 text-fg-neutral"
      data-ds-expect={entries.length}
    >
      {entries.map((entry) => (
        <article key={entry.spec} className="flex flex-col gap-x3">
          <h3 className="text-t5 font-bold">{entry.name}</h3>
          <EntryDemo entry={entry} mode={mode} />
        </article>
      ))}
    </main>
  );
};

export const CatalogPage = () => {
  const q = query();
  const only = q.get("spec")?.split(",").filter(Boolean);
  const mode = q.get("mode");
  return only?.length ? (
    <OnlyPage
      only={only}
      mode={mode === "light" || mode === "dark" ? mode : undefined}
    />
  ) : (
    <FullPage />
  );
};

const FullPage = () => (
  <div className="min-h-screen bg-bg-layer-basement text-fg-neutral">
    <header className="flex flex-col gap-x1_5 border-b border-stroke-neutral-subtle px-x6 py-x6">
      <p className="text-t3 text-fg-neutral-subtle">
        개발 전용 — 운영 빌드에는 들어가지 않는다
      </p>
      <h1 className="text-t9 font-bold">Desk 컴포넌트 라이브러리</h1>
      <p className="text-t4 text-fg-neutral-muted">
        확정 스펙 {totalCount}개 중 {builtCount}개를 만들었다 · 스펙 값{" "}
        {design ? joinMeta([design.file, design.sha256]) : "없음"} (npm run
        design:sync)
      </p>
    </header>
    <div className="flex">
      <nav
        aria-label="묶음"
        className="sticky top-0 hidden h-screen w-[220px] shrink-0 flex-col gap-x1 overflow-y-auto border-r border-stroke-neutral-subtle px-x3 py-x5 md:flex"
      >
        <a
          href="#tokens"
          className="rounded-r2 px-x3 py-x1_5 text-t4 text-fg-neutral-muted hover:bg-bg-layer-default-pressed"
        >
          역할 색
        </a>
        {DS_FAMILIES.map((family) => (
          <a
            key={family.id}
            href={`#${family.id}`}
            className="rounded-r2 px-x3 py-x1_5 text-t4 text-fg-neutral-muted hover:bg-bg-layer-default-pressed"
          >
            {family.title}
          </a>
        ))}
      </nav>
      <main className="flex min-w-0 flex-1 flex-col gap-x12 px-x6 py-x8">
        <section id="tokens" className="flex flex-col gap-x4">
          <h2 className="text-t7 font-bold">역할 색</h2>
          <ModePanels>
            <RoleSwatches />
          </ModePanels>
        </section>
        {DS_FAMILIES.map((family) => (
          <section
            key={family.id}
            id={family.id}
            className="flex flex-col gap-x4"
          >
            <h2 className="text-t7 font-bold">{family.title}</h2>
            {family.entries.map((entry) => (
              <article key={entry.spec} className="flex flex-col gap-x3">
                <h3 className="text-t5 font-bold">{entry.name}</h3>
                <EntryDemo entry={entry} />
              </article>
            ))}
          </section>
        ))}
      </main>
    </div>
  </div>
);
