import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import {
  FieldError,
  FieldValues,
  Resolver,
  ResolverOptions,
  appendErrors,
  get,
  set,
} from 'react-hook-form';
import * as Yup from 'yup';

function getFieldPath(path: string, fields: FieldValues) {
  const field = get(fields, path);
  if (
    field &&
    typeof field === 'object' &&
    'ref' in field &&
    'name' in field &&
    typeof field.name === 'string'
  ) {
    return field.name;
  }
  if (!path.includes('[')) {
    return path;
  }

  // For unregistered paths, let RHF build the same branch as toNestErrors.
  let node: FieldValues | null = {};
  set(node, path, null);
  const keys: string[] = [];
  while (node) {
    const key: string = Object.keys(node)[0];
    if (!key) {
      return path;
    }
    keys.push(key);
    node = node[key];
  }
  return keys.join('.');
}

function parseErrorSchema(
  error: Yup.ValidationError,
  fields: ResolverOptions<FieldValues>['fields'],
  validateAllFieldCriteria: boolean,
) {
  // A null-prototype accumulator avoids false-positive hits from inherited
  // members (e.g. `toString`, `constructor`) when a field is named after
  // one of them — a plain `{}` would make `!previous[path]`
  // truthy-skip those paths and silently drop their errors.
  // With `abortEarly: true` Yup reports the first failure on the error itself
  // and leaves `inner` empty.
  const issues = error.inner && error.inner.length ? error.inner : [error];

  return issues.reduce<Record<string, FieldError>>((previous, error) => {
    // A pathless ValidationError represents the form-level error, just as
    // Yup's ordinary object-level checks report the empty path.
    const path = getFieldPath(error.path ?? '', fields);
    if (!previous[path]) {
      previous[path] = { message: error.message, type: error.type! };
    }

    if (validateAllFieldCriteria) {
      const types = previous[path].types;
      const messages = types && types[error.type!];

      previous[path] = appendErrors(
        path,
        validateAllFieldCriteria,
        previous,
        error.type!,
        messages
          ? ([] as string[]).concat(messages as string[], error.message)
          : error.message,
      ) as FieldError;
    }

    return previous;
  }, Object.create(null));
}

export function yupResolver<Input extends FieldValues, Context, Output>(
  schema:
    | Yup.ObjectSchema<Input, any, Output, any>
    | ReturnType<typeof Yup.lazy<Yup.ObjectSchema<Input, any, Output, any>>>,
  schemaOptions?: Parameters<(typeof schema)['validate']>[1],
  resolverOptions?: {
    mode?: 'async' | 'sync';
    raw?: false;
  },
): Resolver<
  Yup.InferType<typeof schema>,
  Context,
  Yup.InferType<typeof schema>
>;

export function yupResolver<Input extends FieldValues, Context, Output>(
  schema:
    | Yup.ObjectSchema<Input, any, Output, any>
    | ReturnType<typeof Yup.lazy<Yup.ObjectSchema<Input, any, Output, any>>>,
  schemaOptions: Parameters<(typeof schema)['validate']>[1] | undefined,
  resolverOptions: {
    mode?: 'async' | 'sync';
    raw: true;
  },
): Resolver<
  Yup.InferType<typeof schema>,
  Context,
  Yup.InferType<typeof schema>
>;

/**
 * Creates a resolver for react-hook-form using Yup schema validation
 * @param {Yup.ObjectSchema<TFieldValues> | ReturnType<typeof Yup.lazy<Yup.ObjectSchema<TFieldValues>>>} schema - Yup validation schema
 * @param {Parameters<(typeof schema)['validate']>[1]} schemaOptions - Options to pass to Yup's validate/validateSync
 * @param {Object} resolverOptions - Additional resolver configuration
 * @param {('async' | 'sync')} [resolverOptions.mode] - Validation mode
 * @param {boolean} [resolverOptions.raw] - If true, returns raw values instead of validated results
 * @returns {Resolver<Yup.InferType<typeof schema> | Input>} A resolver function compatible with react-hook-form
 * @example
 * const schema = Yup.object({
 *   name: Yup.string().required(),
 *   age: Yup.number().required(),
 * });
 *
 * useForm({
 *   resolver: yupResolver(schema)
 * });
 */
export function yupResolver<Input extends FieldValues, Context, Output>(
  schema:
    | Yup.ObjectSchema<Input, any, Output, any>
    | ReturnType<typeof Yup.lazy<Yup.ObjectSchema<Input, any, Output, any>>>,
  schemaOptions?: Parameters<(typeof schema)['validate']>[1],
  resolverOptions: {
    mode?: 'async' | 'sync';
    raw?: boolean;
  } = {},
): Resolver<Input, Context, Yup.InferType<typeof schema> | Input> {
  return async (values: Input, context, options) => {
    try {
      if (schemaOptions?.context && process.env.NODE_ENV === 'development') {
        // eslint-disable-next-line no-console
        console.warn(
          "You should not used the yup options context. Please, use the 'useForm' context object instead",
        );
      }

      const result = await schema[
        resolverOptions.mode === 'sync' ? 'validateSync' : 'validate'
      ](
        values,
        Object.assign({ abortEarly: false }, schemaOptions, { context }),
      );

      options.shouldUseNativeValidation && validateFieldsNatively({}, options);

      return {
        values: resolverOptions.raw ? Object.assign({}, values) : result,
        errors: {},
      };
    } catch (e: any) {
      if (!e.inner) {
        throw e;
      }

      return {
        values: {},
        errors: toNestErrors(
          parseErrorSchema(
            e,
            options.fields,
            !options.shouldUseNativeValidation &&
              options.criteriaMode === 'all',
          ),
          options,
        ),
      };
    }
  };
}
