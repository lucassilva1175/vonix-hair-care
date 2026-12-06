import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { QuemJaUsou } from "@/components/quem-ja-usou";
import dados from "@/data/quem-ja-usou.json";

describe("Quem já usou", () => {
  it("tem os 24 textos distintos, sem @ nem estrelas inventadas", () => {
    expect(dados).toHaveLength(24);
    expect(dados.some((d) => /@/.test(JSON.stringify(d)))).toBe(false);
    expect(dados.filter((d) => "estrelas" in d).map((d) => d.id)).toEqual([3]);
  });
  it("mostra 3 cartões e abre o resto em Ver mais", async () => {
    render(<QuemJaUsou grupo="marca" />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: /ver mais/i }));
    expect(screen.getAllByRole("listitem")).toHaveLength(15);
  });
  it("Fio de Luz mostra a nota real da Shopee", () => {
    render(<QuemJaUsou grupo="fio" />);
    expect(screen.getByTestId("quem-ja-usou-shopee")).toHaveTextContent("3 avaliações de 5 estrelas na Shopee");
  });
});
