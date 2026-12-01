const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 24 months, Dec 2024 → Nov 2026. */
export const trafficMonths = Array.from({ length: 24 }, (_, i) => {
  const m = (11 + i) % 12;
  const y = 2024 + Math.floor((11 + i) / 12);
  return { short: monthNames[m]!, long: `${monthNames[m]} ${y}` };
});

export const trafficSeries = {
  organic: [352, 349, 356, 361, 358, 355, 362, 366, 360, 357, 363, 368, 365, 361, 367, 372, 370, 374, 379, 383, 380, 386, 391, 396.1],
  paid: [61, 58, 63, 66, 60, 57, 62, 67, 72, 65, 61, 63, 64, 60, 62, 66, 63, 61, 64, 68, 66, 65, 64.8, 69.2],
};
