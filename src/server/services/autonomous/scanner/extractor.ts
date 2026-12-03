// src/server/services/autonomous/scanner/extractor.ts
import { query } from "@/lib/postgres";
import { createHash } from "crypto";

export interface ExtractedField {
  targetTable: string;
  targetField: string;
  extractedValue: string;
  confidence: number;
  sourceQuote: string;
  action: string;
}

export async function extractDocumentFields(uploaderId: string, documentTitle: string, rawText: string): Promise<{ batchId: string; fields: ExtractedField[] }> {
  const fileHash = createHash("sha256").update(rawText).digest("hex");

  // Fetch catalog keyword rules
  const { rows: rules } = await query<{
    domain: string;
    keyword_pattern: string;
    target_table: string;
    target_field: string;
    default_action: string;
    confidence_min: number;
  }>(`SELECT domain, keyword_pattern, target_table, target_field, default_action, confidence_min FROM public.scan_keyword_rules`);

  const fields: ExtractedField[] = [];

  for (const rule of rules) {
    const regex = new RegExp(rule.keyword_pattern, "i");
    const match = rawText.match(regex);
    if (match) {
      const extractedValue = match[1] ?? match[0];
      fields.push({
        targetTable: rule.target_table,
        targetField: rule.target_field,
        extractedValue,
        confidence: 0.95,
        sourceQuote: match[0],
        action: rule.default_action,
      });
    }
  }

  // Fallback default if no rule matched
  if (fields.length === 0) {
    fields.push({
      targetTable: "policy_versions",
      targetField: "general_notice",
      extractedValue: documentTitle,
      confidence: 0.90,
      sourceQuote: rawText.slice(0, 100),
      action: "AUTO_REQUEST",
    });
  }

  // Save batch
  const { rows: batchRows } = await query<{ id: string }>(
    `INSERT INTO public.scan_extraction_batches (uploader_id, document_title, file_hash, raw_text, extracted_fields)
     VALUES ($1::uuid, $2, $3, $4, $5::jsonb)
     RETURNING id::text`,
    [uploaderId, documentTitle, fileHash, rawText, JSON.stringify(fields)]
  );
  const batchId = batchRows[0]!.id;

  // Save request packets
  for (const f of fields) {
    await query(
      `INSERT INTO public.scan_request_packets (batch_id, target_table, target_field, extracted_proposed_value, confidence, source_quote, status)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, 'PENDING_APPROVAL')`,
      [batchId, f.targetTable, f.targetField, f.extractedValue, f.confidence, f.sourceQuote]
    );
  }

  return { batchId, fields };
}
