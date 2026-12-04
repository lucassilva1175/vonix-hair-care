import { z } from "zod";

// Fixed emergency provision scope, never imported by browser components.
export const temporaryOwnerAddress = z.enum([
  "isabela.cpcontato@gmail.com",
  "giovana.souza1.r@gmail.com",
  "lucassiqueirahotmail22@gmail.com",
]);
