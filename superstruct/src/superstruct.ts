import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import { FieldError, FieldValues, Resolver } from 'react-hook-form';
import { Infer, Struct, StructError, validate } from 'superstruct';

function parseErrorSchema(error: StructError) {
  const errors: Record<string, FieldError> = Object.create(null);

  for (const failure of error.failures()) {
    const path = failure.path.join('.');

    // Keep the first failure of a field, like Superstruct's own error
    // message and the other resolvers do.
    if (!errors[path]) {
      errors[path] = { message: failure.message, type: failure.type };
    }
  }

  return errors;
}

// This is required to correctly type the input of the returned function when coerce is true
// superstruct does not store the input type of a schema alongside it
// Infer<typeof schema> gives the output type of the coercion
export function superstructResolver<Input extends FieldValues, Context, Output>(
  schema: Struct<Output, any>,
  schemaOptions: Omit<Parameters<typeof validate>[2], 'coerce'> & {
    coerce: true;
  },
  resolverOptions?: {
    raw?: false;
  },
): Resolver<Input, Context, Output>;

export function superstructResolver<Input extends FieldValues, Context, Output>(
  schema: Struct<Output, any>,
  schemaOptions: Omit<Parameters<typeof validate>[2], 'coerce'> & {
    coerce: true;
  },
  resolverOptions: {
    raw: true;
  },
): Resolver<Input, Context, Input>;

export function superstructResolver<Input extends FieldValues, Context, Output>(
  schema: Struct<Output, any>,
  schemaOptions: Omit<Parameters<typeof validate>[2], 'coerce'> & {
    coerce: true;
  },
  resolverOptions?: {
    raw?: boolean;
  },
): Resolver<Input, Context, Input | Output>;

export function superstructResolver<Input extends FieldValues, Context, Output>(
  schema: Struct<Input, any>,
  schemaOptions?: Parameters<typeof validate>[2],
  resolverOptions?: {
    raw?: false;
  },
): Resolver<Input, Context, Infer<typeof schema>>;

export function superstructResolver<Input extends FieldValues, Context, Output>(
  schema: Struct<Input, any>,
  schemaOptions: Parameters<typeof validate>[2] | undefined,
  resolverOptions: {
    raw: true;
  },
): Resolver<Input, Context, Input>;

/**
 * Creates a resolver for react-hook-form using Superstruct schema validation
 * @param {Struct<TFieldValues, any>} schema - The Superstruct schema to validate against
 * @param {Parameters<typeof validate>[2]} [schemaOptions] - Optional Superstruct validation options
 * @param {Object} resolverOptions - Additional resolver configuration
 * @param {boolean} [resolverOptions.raw=false] - If true, returns raw values rather than validated results
 * @returns {Resolver<Infer<typeof schema>>} A resolver function compatible with react-hook-form
 * @example
 * const schema = struct({
 *   name: string(),
 *   age: number()
 * });
 *
 * useForm({
 *   resolver: superstructResolver(schema)
 * });
 */
export function superstructResolver<Input extends FieldValues, Context, Output>(
  schema: Struct<Input, any>,
  schemaOptions?: Parameters<typeof validate>[2],
  resolverOptions: {
    raw?: boolean;
  } = {},
): Resolver<Input, Context, Input | Output> {
  return (values: Input, _, options) => {
    const result = validate(values, schema, schemaOptions);

    if (result[0]) {
      return {
        values: {},
        errors: toNestErrors(parseErrorSchema(result[0]), options),
      };
    }

    options.shouldUseNativeValidation && validateFieldsNatively({}, options);

    return {
      values: resolverOptions.raw ? Object.assign({}, values) : result[1],
      errors: {},
    };
  };
}
