import { FormControl, FormGroup } from '@angular/forms';
import type { ProviderConfigInput } from '@bbartolome/scriba-contracts/providers';
import {
  contractUrl,
  finiteNumber,
  integerAtLeast,
  PROVIDER_DEFAULTS_COPY,
} from './providers-copies';
import { TEXTS } from './providers-texts';
import type { ProviderFields } from './providers-store';

// The fields shared by the edit form and the guided add flow: the five advanced fields, their
// rules, and the seven-field body built from them (SHL-27 decisions: plain names and hints).

/** The five advanced fields, by their form names. */
export type AdvancedName =
  'temperature' | 'contextSize' | 'maxTokens' | 'timeout' | 'retries';

export type AdvancedValues = Record<AdvancedName, number | null>;
export type AdvancedControls = {
  [name in AdvancedName]: FormControl<number | null>;
};
export type AdvancedProblems = Partial<Record<AdvancedName, string>>;

/** The advanced fields, with the provider defaults a new provider starts from. */
export function advancedControls(): FormGroup<AdvancedControls> {
  return new FormGroup<AdvancedControls>({
    temperature: new FormControl<number | null>(
      PROVIDER_DEFAULTS_COPY.temperature,
    ),
    contextSize: new FormControl<number | null>(
      PROVIDER_DEFAULTS_COPY.contextSize,
    ),
    maxTokens: new FormControl<number | null>(PROVIDER_DEFAULTS_COPY.maxTokens),
    timeout: new FormControl<number | null>(PROVIDER_DEFAULTS_COPY.timeout),
    retries: new FormControl<number | null>(PROVIDER_DEFAULTS_COPY.retries),
  });
}

/** The message for each invalid advanced field. Empty when all five are valid. */
export function advancedProblems(values: AdvancedValues): AdvancedProblems {
  const found: AdvancedProblems = {};
  if (finiteNumber(values.temperature) === undefined) {
    found.temperature = TEXTS.numberInvalid;
  }
  if (integerAtLeast(values.contextSize, 1) === undefined) {
    found.contextSize = TEXTS.wholeAtLeastOne;
  }
  if (integerAtLeast(values.maxTokens, 1) === undefined) {
    found.maxTokens = TEXTS.wholeAtLeastOne;
  }
  if (integerAtLeast(values.timeout, 0) === undefined) {
    found.timeout = TEXTS.wholeAtLeastZero;
  }
  if (integerAtLeast(values.retries, 0) === undefined) {
    found.retries = TEXTS.wholeAtLeastZero;
  }
  return found;
}

/** The five advanced values as the body takes them, or undefined while one is invalid (D13). */
export function advancedFields(
  values: AdvancedValues,
):
  | Pick<
      ProviderFields,
      'temperature' | 'contextSize' | 'maxTokens' | 'timeout' | 'retries'
    >
  | undefined {
  const temperature = finiteNumber(values.temperature);
  const contextSize = integerAtLeast(values.contextSize, 1);
  const maxTokens = integerAtLeast(values.maxTokens, 1);
  const timeout = integerAtLeast(values.timeout, 0);
  const retries = integerAtLeast(values.retries, 0);
  if (
    temperature === undefined ||
    contextSize === undefined ||
    maxTokens === undefined ||
    timeout === undefined ||
    retries === undefined
  ) {
    return undefined;
  }
  return { temperature, contextSize, maxTokens, timeout, retries };
}

/** The seven editable fields, or undefined while a field is invalid (D13). */
export function providerFieldsOf(
  basic: { baseURL: string; model: string },
  advanced: AdvancedValues,
): ProviderFields | undefined {
  const baseURL = contractUrl(basic.baseURL);
  const rest = advancedFields(advanced);
  if (baseURL === undefined || rest === undefined) {
    return undefined;
  }
  return { baseURL, model: basic.model, ...rest };
}

/** The fields as a connection-test draft, which takes the kind as well. */
export function draftOf(fields: ProviderFields): ProviderConfigInput {
  return { kind: 'openai-compatible', ...fields };
}
