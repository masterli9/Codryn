export function planDesktopPhases(files) {
  const priceCard = 'tests/desktop/r5-price-card.test.ts';
  if (!Array.isArray(files) || files.some(file => typeof file !== 'string'
    || (!/^tests\/desktop\/r[34]-[^/\\]+\.test\.ts$/u.test(file) && file !== priceCard))
    || new Set(files).size !== files.length) throw new Error('R3_DESKTOP_PLAN_INVALID');
  const phases = ['r3','r4'].map(id => ({ id,
    files: files.filter(file => file.startsWith(`tests/desktop/${id}-`)).sort(), timeoutMs: 600000 }));
  if (phases.some(phase => !phase.files.length)) throw new Error('R3_DESKTOP_PLAN_INVALID');
  if (files.includes(priceCard)) phases.push({ id:'r5', files:[priceCard], timeoutMs:600000 });
  return phases;
}
