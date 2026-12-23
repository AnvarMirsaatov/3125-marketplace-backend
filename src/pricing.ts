import { money } from "./db.js";
type Price = Parameters<typeof money>[0];
export const discount = (price: Price, old?: Price | null) =>
  old ? money(old).minus(price).times(100).div(old).round().toNumber() : 0;
