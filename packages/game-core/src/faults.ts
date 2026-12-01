/**
 * Typed internal fault for the formal game-core base modules (random / math / time).
 *
 * Per interface doc 15 §4, pure functions throw a typed fault on violated
 * preconditions; the application layer maps it to INVALID_ARGUMENT /
 * NUMERIC_LIMIT / INVARIANT_VIOLATION. `code` is a frozen ErrorCode from the
 * public contract, never a re-invented business code.
 */
import type { ErrorCode } from '@idle-fishing/contracts';

export class CoreFault extends Error {
  readonly code: ErrorCode;
  readonly detail?: string;

  constructor(code: ErrorCode, message: string, detail?: string) {
    super(message);
    this.name = 'CoreFault';
    this.code = code;
    this.detail = detail;
  }
}

export function invalidArgument(message: string, detail?: string): CoreFault {
  return new CoreFault('INVALID_ARGUMENT', message, detail);
}

export function numericLimit(message: string, detail?: string): CoreFault {
  return new CoreFault('NUMERIC_LIMIT', message, detail);
}
