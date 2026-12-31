export type Offer = Record<string, unknown>;

/** Keep the entire row when projecting known fields into the editor. */
export function parseOffers(content: string): Offer[] | undefined {
  try {
    const rows: unknown = JSON.parse(content);
    if (Array.isArray(rows) && rows.every(row => row && typeof row === 'object' && !Array.isArray(row))) return rows;
  } catch { /* The JSON text remains editable while its syntax is incomplete. */ }
}
