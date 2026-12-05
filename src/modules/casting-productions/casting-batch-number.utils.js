// Replace this mapping with database settings when prefixes become configurable.
export const CASTING_BATCH_PREFIXES = Object.freeze({
  grid: 'GC',
  spine: 'SC'
});

export function getCastingBatchNumberStem (castingType, productionDate) {
  const prefix = CASTING_BATCH_PREFIXES[castingType];
  if (!prefix) throw new Error('Invalid casting type for batch numbering');

  const date = String(productionDate ?? '');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(`${date}T00:00:00.000Z`)) ||
    new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
  ) {
    throw new Error('A valid Production Date is required for batch numbering');
  }
  return `${prefix}-${date.replaceAll('-', '')}-`;
}
