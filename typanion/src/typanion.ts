import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import type {
  FieldError,
  FieldErrors,
  FieldValues,
  Resolver,
} from 'react-hook-form';
import * as t from 'typanion';
import { parseError } from './parseError';

function parseErrors(errors: string[]) {
  // See the matching comment in the zod resolver's `parseZod3Issues`.
  const parsedErrors: FieldErrors = Object.create(null);

  for (const error of errors) {
    const { field, message } = parseError(error);

    // Several options of `isOneOf` can fail on the same field, keep the first
    if (!parsedErrors[field]) {
      parsedErrors[field] = { message } as FieldError;
    }
  }

  return parsedErrors;
}

export function typanionResolver<Input extends FieldValues, Context, Output>(
  schema: t.StrictValidator<Input, Input>,
  schemaOptions?: Pick<t.ValidationState, 'coercions' | 'coercion'>,
  resolverOptions?: {
    mode?: 'async' | 'sync';
    raw?: false;
  },
): Resolver<Input, Context, t.InferType<typeof schema>>;

export function typanionResolver<Input extends FieldValues, Context, Output>(
  schema: t.StrictValidator<Input, Input>,
  schemaOptions: Pick<t.ValidationState, 'coercions' | 'coercion'> | undefined,
  resolverOptions: {
    mode?: 'async' | 'sync';
    raw: true;
  },
): Resolver<Input, Context, Input>;

/**
 * Creates a resolver for react-hook-form using Typanion schema validation
 * @param {t.StrictValidator<TFieldValues, TFieldValues>} schema - The Typanion schema to validate against
 * @param {Pick<t.ValidationState, 'coercions' | 'coercion'>} [schemaOptions] - Optional Typanion validation options
 * @param {Object} [resolverOptions] - Optional resolver configuration
 * @param {boolean} [resolverOptions.raw=false] - If true, returns raw values instead of coerced results
 * @returns {Resolver<t.InferType<typeof schema>>} A resolver function compatible with react-hook-form
 * @example
 * const schema = t.isObject({
 *   name: t.isString(),
 *   age: t.isInteger()
 * });
 *
 * useForm({
 *   resolver: typanionResolver(schema)
 * });
 */
export function typanionResolver<Input extends FieldValues, Context, Output>(
  schema: t.StrictValidator<Input, Input>,
  schemaOptions: Pick<t.ValidationState, 'coercions' | 'coercion'> = {},
  resolverOptions: { raw?: boolean } = {},
): Resolver<Input, Context, Output | Input> {
  return (values: Input, _, options) => {
    const rawErrors: string[] = [];
    const coercions: t.Coercion[] | undefined = schemaOptions.coercions && [];
    const parsedValues = coercions ? structuredClone(values) : values;
    const isValid = schema(
      parsedValues,
      Object.assign(
        {},
        {
          errors: rawErrors,
        },
        schemaOptions,
        { coercions },
      ),
    );
    const parsedErrors = parseErrors(rawErrors);

    if (isValid) {
      if (coercions) {
        for (const [, coercion] of coercions) {
          coercion();
        }
      }

      options.shouldUseNativeValidation &&
        validateFieldsNatively(parsedErrors, options);

      return {
        values: resolverOptions.raw ? Object.assign({}, values) : parsedValues,
        errors: {},
      };
    }

    return { values: {}, errors: toNestErrors(parsedErrors, options) };
  };
}
