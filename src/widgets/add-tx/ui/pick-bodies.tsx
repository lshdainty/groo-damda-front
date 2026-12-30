import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";

import { LogoTile } from "@/shared/ds/logo-tile";
import { List, ListButtonItem } from "@/shared/ds/list";
import { PickLoadGate } from "@/shared/ui/groo/pick-load";
import type { TxForm } from "../model/use-tx-form";
import type { PickName } from "./tx-parts";
import type { Asset } from "@/entities/asset";
import { CategoryPickList } from "@/features/expense/ui/CategoryPickList";

// 받는 중 · 실패 꼴은 프리셋 · 반복 거래 고르기와 한 벌(shared/ui/groo/pick-load)

function PickEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 px-global-gutter py-x3 font-sans text-t4 text-fg-neutral-subtle">
      {children}
    </p>
  );
}

/**
 * 카테고리 고르기 (D 22) — 본문은 반복 · 프리셋 · 나누기와 같은 `CategoryPickList`(최상위마다 제 묶음).
 * 누르면 바로 넣고 닫힌다. 고른 줄은 오른쪽 체크.
 */
export function CategoryPickBody({
  f,
  close,
}: {
  f: TxForm;
  close: () => void;
}) {
  const { t } = useTranslation("expense");
  return (
    <PickLoadGate
      query={f.categoriesQ}
      failedTitle={t("addTx.categoryLoadFailed")}
    >
      {() => <CategoryList f={f} close={close} />}
    </PickLoadGate>
  );
}

function CategoryList({ f, close }: { f: TxForm; close: () => void }) {
  const { t } = useTranslation("expense");
  return (
    <CategoryPickList
      categories={f.categories}
      kind={f.type}
      selectedRowId={f.categoryRowId}
      empty={<PickEmpty>{t("addTx.noCategoryOfType")}</PickEmpty>}
      onPick={(rowId) => {
        if (f.categoryRowId !== rowId) {
          f.setCategoryRowId(rowId);
          f.clearPresetMark();
        }
        close();
      }}
    />
  );
}

const ASSET_ORDER = (a: Asset, b: Asset) => a.sortOrder - b.sortOrder;

/** 줄 하나 — Logo Tile 40 + 이름 + 설명(기관) */
function AssetLine({
  asset,
  on,
  onPick,
}: {
  asset: Asset;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <ListButtonItem
      title={asset.assetName}
      detail={asset.institution ?? undefined}
      aria-current={on ? true : undefined}
      prefix={
        <LogoTile
          name={asset.institution || asset.assetName}
          face={asset.institution ? "institution" : "name"}
          size={40}
        />
      }
      suffix={on ? <Check aria-hidden /> : undefined}
      onClick={onPick}
    />
  );
}

/**
 * 계좌·카드 고르기 — 맨 앞 "계좌·카드 없음" + 지금 거르기 그대로(결제 수단별 · 지출에서 예적금 빼기).
 * 허용 계좌가 0 이면 시트 안 안내(R9). `exclude` 는 이체에서 반대쪽 계좌를 뺀다.
 */
export function AssetPickBody({
  f,
  value,
  onPick,
  close,
  name,
  list,
  allowNone = false,
  noneLabel,
}: {
  f: TxForm;
  value: number | null;
  onPick: (rowId: number | null) => void;
  close: () => void;
  /** 목록 이름 — 고르기 표면이 준다(시트는 시트 제목을 잇는다) */
  name: PickName;
  /** 고를 수 있는 자산 목록 */
  list: Asset[];
  allowNone?: boolean;
  noneLabel?: string;
}) {
  const { t } = useTranslation("expense");
  const sorted = [...list].sort(ASSET_ORDER);
  return (
    <PickLoadGate query={f.assetsQ} failedTitle={t("addTx.assetLoadFailed")}>
      {() => (
        <div className="-mx-x6">
          {sorted.length === 0 && (
            <PickEmpty>
              {f.type === "INCOME"
                ? t("addTx.noPickableDepositAsset")
                : t("addTx.noPickableAsset")}
            </PickEmpty>
          )}
          <List {...name}>
            {allowNone && (
              <ListButtonItem
                title={
                  noneLabel ??
                  (f.type === "INCOME"
                    ? t("addTx.noDepositAccount")
                    : t("addTx.noAccountOption"))
                }
                aria-current={value == null ? true : undefined}
                suffix={value == null ? <Check aria-hidden /> : undefined}
                onClick={() => {
                  if (value != null) onPick(null);
                  close();
                }}
              />
            )}
            {sorted.map((a) => (
              <AssetLine
                key={a.rowId}
                asset={a}
                on={value === a.rowId}
                onPick={() => {
                  if (value !== a.rowId) onPick(a.rowId);
                  close();
                }}
              />
            ))}
          </List>
        </div>
      )}
    </PickLoadGate>
  );
}

/** 단순 하나 고르기 — 결제 수단 · 할부 */
export function SimplePickBody<V extends string>({
  name,
  items,
  value,
  onPick,
  close,
}: {
  /** 목록 이름 — 고르기 표면이 준다(시트는 시트 제목을 잇는다) */
  name: PickName;
  items: { value: V; label: string }[];
  value: V;
  onPick: (v: V) => void;
  close: () => void;
}) {
  return (
    <div className="-mx-x6">
      <List {...name}>
        {items.map((it) => (
          <ListButtonItem
            key={it.value}
            title={it.label}
            aria-current={it.value === value ? true : undefined}
            suffix={it.value === value ? <Check aria-hidden /> : undefined}
            onClick={() => {
              if (it.value !== value) onPick(it.value);
              close();
            }}
          />
        ))}
      </List>
    </div>
  );
}
