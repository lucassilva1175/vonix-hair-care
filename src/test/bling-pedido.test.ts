import { describe, expect, it } from "vitest";
import { codigoBling, montarPedidoBling } from "@/lib/bling.server";

const aviso = {
  id: 135979940,
  total: 180.4,
  freight_value: 0,
  freight_type: "Standard",
  customer: {
    fullname: "Simone Aparecida",
    email: "cliente@example.com",
    telephone: "31999999999",
    document_number: "10480982651",
    postcode: "35865000",
    address_street: "Rua Bela Vista",
    address_street_number: "54A",
    address_street_complement: "Casa C",
    address_street_district: "Centro",
    address_city: "Dom Joaquim",
    address_state: "MG",
  },
  bundles: [{ products: [{ name: "Botox Vonix (1Kg)", quantity: 1, price: 189.9 }] }],
};

describe("pedido do site para o Bling", () => {
  it("monta cliente, endereço, item e desconto a partir do aviso da Appmax", () => {
    const p = montarPedidoBling(aviso)!;
    expect(p.numeroLoja).toBe("135979940");
    expect(p.contato).toMatchObject({ nome: "Simone Aparecida", tipoPessoa: "F", numeroDocumento: "10480982651" });
    expect(p.transporte.etiqueta).toMatchObject({ bairro: "Centro", municipio: "Dom Joaquim", uf: "MG", cep: "35865000", numero: "54A" });
    expect(p.itens).toEqual([{ codigo: "VX-444744", descricao: "Botox Vonix (1Kg)", unidade: "UN", quantidade: 1, valor: 189.9 }]);
    expect(p.desconto.valor).toBe(9.5);
  });

  it("CNPJ vira pessoa jurídica e aviso incompleto não monta pedido", () => {
    expect(montarPedidoBling({ ...aviso, customer: { ...aviso.customer, document_number: "12345678000199" } })!.contato.tipoPessoa).toBe("J");
    expect(montarPedidoBling({ ...aviso, bundles: [] })).toBeNull();
  });

  it("só dá código do Bling quando o nome casa sem dúvida", () => {
    expect(codigoBling("Botox Line com formol (1Kg)")).toBe("VX-444803");
    expect(codigoBling("Botox Line Matizador com formol (1Kg)")).toBe("VX-443804");
    expect(codigoBling("Combo Botox Vonix + Shampoo Anti-Resíduo")).toBeUndefined();
  });
});
