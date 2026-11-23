export function damageShares(contributions) {
  const entries = [...contributions].filter(
    ([actor, damage]) => Number.isInteger(actor) && Number.isFinite(damage) && damage > 0,
  );
  const totalDamage = entries.reduce((total, [, damage]) => total + damage, 0);
  return totalDamage > 0
    ? entries.map(([actor, damage]) => [actor, damage / totalDamage])
    : [];
}