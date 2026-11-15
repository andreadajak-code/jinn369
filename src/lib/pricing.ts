/** Profit for one item: retail price minus Printful base cost (shipping/tax NOT included). */
export const grossProfit = (retail: number, cost: number) => Math.round((retail - cost) * 100) / 100;

/** Margin as a percentage of the retail price. Returns 0 when retail is 0 or less. */
export const marginPct = (retail: number, cost: number) =>
  retail > 0 ? Math.round(((retail - cost) / retail) * 1000) / 10 : 0;

/** Retail price that gives the wanted margin (%) on a cost, rounded up to x.99. */
export const priceForMargin = (cost: number, margin: number) => {
  if (margin >= 100) throw new Error("Margin must be below 100%");
  const raw = cost / (1 - margin / 100);
  return Math.ceil(raw) - 0.01;
};
