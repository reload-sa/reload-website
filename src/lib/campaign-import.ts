function csv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], value = "", quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        value += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else if (ch === undefined) throw new Error("invalid_file");
      else value += ch;
    } else if (ch === '"' && !value) quoted = true;
    else if (ch === ",") {
      row.push(value);
      value = "";
    } else if (ch === "\n" || ch === undefined) {
      row.push(value.replace(/\r$/, ""));
      if (row.some((cell) => cell.trim())) rows.push(row);
      if (rows.length > 5001) throw new Error("invalid_audience_size");
      row = [];
      value = "";
    } else value += ch;
  }
  return rows;
}

export async function readCampaignContacts(file: File) {
  if (file.size > 2_000_000) throw new Error("file_too_large");
  const rows = /\.xlsx$/i.test(file.name)
    ? await (await import("read-excel-file/browser")).readSheet(file)
    : /\.csv$/i.test(file.name)
    ? csv((await file.text()).replace(/^\uFEFF/, ""))
    : [];
  const header =
    rows[0]?.map((cell) => String(cell ?? "").trim().toLowerCase()) ?? [];
  const phone = header.findIndex((cell) =>
    ["phone", "mobile", "الجوال", "رقم الجوال"].includes(cell)
  );
  const name = header.findIndex((cell) => ["name", "الاسم"].includes(cell));
  if (phone < 0 || rows.length < 2) throw new Error("invalid_file");
  if (rows.length > 5001) throw new Error("invalid_audience_size");
  return rows.slice(1).filter((row) =>
    row.some((cell) => cell !== "" && cell != null)
  ).map((row) => ({
    phone: String(row[phone] ?? ""),
    name: name < 0 ? "" : String(row[name] ?? ""),
  }));
}
