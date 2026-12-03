import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  list: vi.fn(), generate: vi.fn(), provision: vi.fn(), inspect: vi.fn(), clipboard: vi.fn(),
}));
vi.mock("@/lib/affiliate-functions", () => ({
  getPendingAffiliateOwnerActivations: mocks.list,
  inspectAffiliateOwnerSenderStatus: mocks.inspect,
  createPendingAffiliateOwnerActivationLink: mocks.generate,
  provisionPendingAffiliateOwnerTemporaryPassword: mocks.provision,
}));
vi.mock("@/lib/affiliate-portal-urls", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/affiliate-portal-urls")>()),
  AFFILIATE_PORTAL_ORIGIN: "https://vonix-qa.invalid",
}));
import { AffiliateOwnerActivationPanel } from "@/components/affiliate-owner-activation-panel";
const email = "qa-owner@example.invalid";
const destination = "https://vonix-qa.invalid/acesso-equipe-afiliadas";
const fragment = "#vonix_invite=" + "a".repeat(64);
const link = destination + fragment;
beforeEach(() => {
  vi.resetAllMocks();
  mocks.list.mockResolvedValue({ ok: true, owners: [{ email }] });
  mocks.inspect.mockResolvedValue({ ok: true, diagnosis: { status: "verified", domain: "example.invalid" } });
  mocks.clipboard.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: mocks.clipboard } });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
async function generate(value: string) {
  mocks.generate.mockResolvedValue({ ok: true, recipient: email, link: value });
  render(<AffiliateOwnerActivationPanel />);
  await screen.findByText(email);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Gerar link individual" }));
  await waitFor(() => expect(mocks.generate).toHaveBeenCalledWith({ data: { email } }));
}
describe("owner activation uses reviewed portal origin, not commerce origin", () => {
  it("accepts the exact isolated portal and copies once without exposing the token", async () => {
    await generate(link);
    const copy = await screen.findByRole("button", { name: /Copiar link para compartilhar em privado/ });
    expect(document.body.textContent).not.toContain(fragment);
    expect(document.querySelector('a[href*="vonix_invite"]')).toBeNull();
    fireEvent.click(copy);
    await waitFor(() => expect(mocks.clipboard).toHaveBeenCalledExactlyOnceWith(link));
    expect(screen.queryByRole("button", { name: /Copiar link para compartilhar em privado/ })).not.toBeInTheDocument();
  });
  it.each([
    "https://vonixhair.com/acesso-equipe-afiliadas" + fragment,
    "https://vonix-qa.invalid.evil.invalid/acesso-equipe-afiliadas" + fragment,
    "http://vonix-qa.invalid/acesso-equipe-afiliadas" + fragment,
    "https://vonix-qa.invalid:8443/acesso-equipe-afiliadas" + fragment,
    "https://qa@vonix-qa.invalid/acesso-equipe-afiliadas" + fragment,
    destination + "?next=other" + fragment,
    destination + "/other" + fragment,
    destination + "#vonix_invite=short",
    link + "&extra=1",
  ])("rejects noncanonical activation link without clipboard or visible token: %s", async (value) => {
    await generate(value);
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: /Copiar link para compartilhar em privado/ })).not.toBeInTheDocument();
    expect(mocks.clipboard).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain(fragment);
  });
});
