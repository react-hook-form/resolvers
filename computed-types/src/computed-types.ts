import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import FunctionType from 'computed-types/lib/schema/FunctionType';
// The package root exports ValidationError only as a type
import { ValidationError } from 'computed-types/lib/schema/errors.js';
import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';

const isValidationError = (error: any): error is ValidationError =>
  error?.errors != null || error instanceof ValidationError;

function parseErrorSchema(computedTypesError: ValidationError) {
  const parsedErrors: FieldErrors = {};
  // A failed .test() or .error() of the root schema has no list of errors
  const errors = computedTypesError.errors ?? [
    { path: computedTypesError.path ?? [], error: computedTypesError },
  ];
  return errors.reduce((acc, error) => {
    acc[error.path.join('.')] = {
      type: error.error.name,
      message: error.error.message,
    };

    return acc;
  }, parsedErrors);
}

/**
 * Creates a resolver for react-hook-form using computed-types schema validation
 * @param {Schema} schema - The computed-types schema to validate against
 * @returns {Resolver<Type<typeof schema>>} A resolver function compatible with react-hook-form
 * @example
 * const schema = Schema({
 *   name: string,
 *   age: number
 * });
 *
 * useForm({
 *   resolver: computedTypesResolver(schema)
 * });
 */
export function computedTypesResolver<
  Input extends FieldValues,
  Context,
  Output,
>(schema: FunctionType<Output, [Input]>): Resolver<Input, Context, Output> {
  return async (values, _, options) => {
    try {
      const data = await schema(values);

      options.shouldUseNativeValidation && validateFieldsNatively({}, options);

      return {
        errors: {},
        values: data,
      };
    } catch (error: any) {
      if (isValidationError(error)) {
        return {
          values: {},
          errors: toNestErrors(parseErrorSchema(error), options),
        };
      }

      throw error;
    }
  };
}
