import { json2csv } from "json-2-csv";

export const CSV_KEYS = [
  { field: "id", title: "ID" },
  { field: "documentId", title: "Document ID" },
  { field: "action", title: "Action" },
  { field: "method", title: "Method" },
  { field: "url", title: "URL" },
  { field: "statusCode", title: "Status Code" },
  { field: "user.email", title: "User" },
  { field: "data", title: "Data" },
  { field: "createdAt", title: "Created At" },
  { field: "updatedAt", title: "Updated At" },
  // Added in 0.1.0, kept at the end so existing column positions do not change
  { field: "duration", title: "Duration (ms)" },
  { field: "ip", title: "IP Address" },
  { field: "userAgent", title: "User Agent" },
  { field: "apiToken", title: "API Token" },
  { field: "requestBody", title: "Request Body" },
];

/** Number of logs loaded from the database at a time when exporting */
export const CSV_BATCH_SIZE = 500;

const CSV_OPTIONS = {
  keys: CSV_KEYS,
  trimHeaderFields: true,
  emptyFieldValue: "N/A",
  expandNestedObjects: true,
};

/**
 * Generate a CSV export in chunks, newest logs first.
 *
 * Logs are loaded `batchSize` at a time using the id as a cursor, so the memory used does not
 * grow with the number of logs and logs created during the export do not shift the batches.
 *
 * @param fetchBatch Loads the logs with an id lower than `beforeId` (all logs when undefined), newest first
 * @param sanitize Applied to every log before it is written
 */
export async function* generateCsvChunks(
  fetchBatch: (beforeId: number | undefined, limit: number) => Promise<any[]>,
  sanitize: (log: any) => Promise<any> | any = (log) => log,
  batchSize = CSV_BATCH_SIZE
): AsyncGenerator<string> {
  let beforeId: number | undefined;
  let first = true;

  while (true) {
    const batch = await fetchBatch(beforeId, batchSize);
    if (!batch.length) {
      // Always return at least the header
      if (first) yield json2csv([], { ...CSV_OPTIONS, excelBOM: true });
      return;
    }

    const rows = await Promise.all(batch.map((log) => sanitize(log)));
    const csv = json2csv(rows, { ...CSV_OPTIONS, excelBOM: first, prependHeader: first });
    yield first ? csv : `\n${csv}`;

    first = false;
    beforeId = batch[batch.length - 1].id;
    if (batch.length < batchSize) return;
  }
}

/** Generate the full CSV as a string */
export const generateCsv = async (...args: Parameters<typeof generateCsvChunks>) => {
  let csv = "";
  for await (const chunk of generateCsvChunks(...args)) csv += chunk;
  return csv;
};
