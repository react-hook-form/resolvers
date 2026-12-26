import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import type {
  FieldError,
  FieldErrors,
  FieldValues,
  Resolver,
} from 'react-hook-form';
import * as t from 'typanion';

function parseErrors(errors: string[], parsedErrors: FieldErrors = {}) {
  return errors.reduce((acc, error) => {
    const fieldIndex = error.indexOf(':');

    // `isOneOf` adds the number of the failed branch to the path, for example
    // `.contact#2.email`, or `.#2.email` when the whole schema is a union
    const field = error
      .slice(1, fieldIndex)
      .replace(/^(#\d+)+\.|(#\d+)+(?=[.[]|$)/g, '');
    const message = error.slice(fieldIndex + 1).trim();

    acc[field] = {
      message,
    } as FieldError;

    return acc;
  }, parsedErrors);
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
