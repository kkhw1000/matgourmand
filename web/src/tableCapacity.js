export const defaultMinimum = seats => Math.ceil(seats / 2);
export const validMinimum = ({ minGuests, seats }) => Number.isSafeInteger(minGuests) && minGuests >= 1 && minGuests <= seats;

export function fixedTables(saved = []) {
  const types = new Map([1, 2, 4, 6].map(seats => [seats, { seats, quantity: 0, minGuests: defaultMinimum(seats) }]));
  for (const { seats, quantity, minGuests = defaultMinimum(seats) } of saved) {
    types.set(seats, { seats, quantity: (types.get(seats)?.quantity ?? 0) + quantity, minGuests });
  }
  return Array.from(types.values()).sort((a, b) => a.seats - b.seats);
}

export function tableCapacity(rows) {
  return rows.reduce((total, row) => total + row.seats * row.quantity, 0);
}
