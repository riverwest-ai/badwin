/** 検索用に、全角/半角・大文字/小文字・カタカナ/ひらがな・空白の違いをなくす */
export function normalizeName(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s+/g, "");
}

/** 名前で絞り込む。前方一致を先に、途中一致を後に並べ、それぞれ元の順番は保つ */
export function searchByName<T extends { name: string }>(
  items: T[],
  query: string
): T[] {
  const q = normalizeName(query);
  if (!q) return items;
  const starts: T[] = [];
  const includes: T[] = [];
  for (const item of items) {
    const name = normalizeName(item.name);
    if (name.startsWith(q)) starts.push(item);
    else if (name.includes(q)) includes.push(item);
  }
  return [...starts, ...includes];
}
