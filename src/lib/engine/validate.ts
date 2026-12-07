import Ajv from "ajv";
import schema from "./brd-schema.json";
import type { BrdDocument } from "./types";
const ajv = new Ajv({ allErrors: true });
const validate = ajv.compile<BrdDocument>(schema);
export function validateBrdDocument(raw: unknown): asserts raw is BrdDocument {
  if (!validate(raw))
    throw new Error(
      `JSON BRD tidak sesuai schema: ${ajv.errorsText(validate.errors)}`,
    );
}
