import { describe, expect, it } from "vitest";
import { holdingNameOf, pickHoldingName } from "./holding-name";

const full = {
  nameKr: "숲빛전자",
  nameEn: "Forest Electronics",
  holdingName: "내 전자주",
  symbol: "005930",
};

describe("종목 이름 고르기 — 화면 언어를 따른다", () => {
  it("ko: nameKr → nameEn → holdingName → 심볼", () => {
    expect(pickHoldingName(full, "ko").name).toBe("숲빛전자");
    expect(pickHoldingName({ ...full, nameKr: null }, "ko").name).toBe(
      "Forest Electronics",
    );
    expect(
      pickHoldingName({ ...full, nameKr: null, nameEn: null }, "ko").name,
    ).toBe("내 전자주");
    expect(
      pickHoldingName({ symbol: "005930", nameKr: null, nameEn: null }, "ko")
        .name,
    ).toBe("005930");
  });

  it("en: nameEn → nameKr → holdingName → 심볼", () => {
    expect(pickHoldingName(full, "en").name).toBe("Forest Electronics");
    expect(pickHoldingName({ ...full, nameEn: null }, "en").name).toBe(
      "숲빛전자",
    );
    expect(
      pickHoldingName({ ...full, nameKr: null, nameEn: null }, "en").name,
    ).toBe("내 전자주");
    expect(pickHoldingName({ symbol: "AAPL" }, "en").name).toBe("AAPL");
  });

  it("지역 붙은 언어 코드도 같은 순서다(ko-KR · en-US)", () => {
    expect(pickHoldingName(full, "ko-KR").name).toBe("숲빛전자");
    expect(pickHoldingName(full, "en-US").name).toBe("Forest Electronics");
  });

  it("빈 글 · 공백뿐인 이름은 없는 것으로 본다 — 다음 후보로 넘어간다", () => {
    expect(
      pickHoldingName({ ...full, nameKr: "  ", nameEn: "" }, "ko").name,
    ).toBe("내 전자주");
    expect(
      pickHoldingName(
        { nameKr: "", nameEn: " ", holdingName: "", symbol: "" },
        "ko",
      ),
    ).toEqual({ name: "", code: null });
  });

  it("이름이 코드와 다르면 코드를 보조로, 같으면 코드 없음", () => {
    expect(pickHoldingName(full, "ko").code).toBe("005930");
    expect(pickHoldingName({ symbol: "AAPL" }, "ko").code).toBeNull();
    expect(pickHoldingName({ holdingName: "금 현물" }, "ko").code).toBeNull();
  });

  it("종목 마스터 한 건(검색 결과 · 관심 종목) — 국내는 영문 이름이 없을 수 있다", () => {
    const kr = {
      symbol: "005930",
      nameKr: "숲빛전자",
      nameEn: null,
      marketCode: "KOSPI",
    };
    const us = {
      symbol: "AAPL",
      nameKr: "애플",
      nameEn: "Apple Inc.",
      marketCode: "NAS",
    };
    expect(pickHoldingName(kr, "ko")).toEqual({
      name: "숲빛전자",
      code: "005930",
    });
    expect(pickHoldingName(kr, "en")).toEqual({
      name: "숲빛전자",
      code: "005930",
    });
    expect(pickHoldingName(us, "ko")).toEqual({ name: "애플", code: "AAPL" });
    expect(pickHoldingName(us, "en")).toEqual({
      name: "Apple Inc.",
      code: "AAPL",
    });
  });

  it("보유 한 줄 — 연동만 심볼을 코드로 본다", () => {
    expect(
      holdingNameOf(
        {
          linked: true,
          tossSymbol: "AAPL",
          nameKr: "애플",
          nameEn: "Apple",
          holdingName: null,
        },
        "en",
      ),
    ).toEqual({ name: "Apple", code: "AAPL" });
    expect(
      holdingNameOf(
        {
          linked: false,
          tossSymbol: "AAPL",
          nameKr: null,
          nameEn: null,
          holdingName: "직접 적은 금",
        },
        "ko",
      ),
    ).toEqual({ name: "직접 적은 금", code: null });
  });
});
