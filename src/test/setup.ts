import "@testing-library/jest-dom/vitest";
import { appmaxNoSite } from "@/lib/appmax-no-site";

// Os testes do formulário da Appmax continuam valendo; o que vale no ar (desligada) é testado em so-youshop.test.tsx.
appmaxNoSite.ligada = true;

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
