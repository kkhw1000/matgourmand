export const tableKey = (row) => row?.tableSeats ? row.tableSeats + ":" + row.tableNumber : "";
export const defaultTableName = (seats, number) => seats + "인용 " + number + "번 테이블";

export function tableName(row, store) {
  if (!row?.tableSeats) return "미배정";
  return store?.tableNames?.[tableKey(row)] || defaultTableName(row.tableSeats, row.tableNumber);
}

export function tableOptionLabel(row, store) {
  const name = tableName(row, store);
  const number = row.tableSeats + "인용 " + row.tableNumber + "번";
  return name.startsWith(number + " ") || name === number ? name : `${name} (${number})`;
}

// Retain only custom names for individual tables that still exist.
export function customTableNames(names, types) {
  const entries = Object.entries(names ?? {}).filter(([key, name]) => {
    const [seats, number] = key.split(":").map(Number);
    return key === seats + ":" + number && Number.isSafeInteger(number) && number > 0 &&
      types.some(type => type.seats === seats && type.quantity >= number) &&
      typeof name === "string" && name.trim() && name.trim() !== defaultTableName(seats, number);
  });
  return Object.fromEntries(entries.map(([key, name]) => [key, name.trim()]));
}
