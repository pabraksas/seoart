/** Внутренний тип для промпта: только то, что модель видит. */
export interface RawCandidateLike {
  readonly phrase: string;
  readonly normalized: string;
}
