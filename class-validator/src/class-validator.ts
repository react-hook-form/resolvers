import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import {
  ClassConstructor,
  ClassTransformOptions,
  plainToClass,
} from 'class-transformer';
import {
  ValidationError,
  ValidatorOptions,
  validate,
  validateSync,
} from 'class-validator';
import { FieldErrors, Resolver } from 'react-hook-form';

function parseErrorSchema(
  errors: ValidationError[],
  validateAllFieldCriteria: boolean,
  parsedErrors: FieldErrors = Object.create(null),
  path = '',
) {
  return errors.reduce((acc, error) => {
    const _path = [path, error.property].filter(Boolean).join('.');

    if (error.constraints) {
      if (!acc[_path]) {
        const key = Object.keys(error.constraints)[0];
        acc[_path] = {
          type: key,
          message: error.constraints[key],
        };
      }

      const _e = acc[_path];
      if (validateAllFieldCriteria && _e) {
        // An object without metadata reports `unknownValue` on the same path as
        // the field's own error, so keep the constraints of both
        Object.assign(_e, { types: { ..._e.types, ...error.constraints } });
      }
    }

    if (error.children && error.children.length) {
      parseErrorSchema(error.children, validateAllFieldCriteria, acc, _path);
    }

    return acc;
  }, parsedErrors);
}

/**
 * Creates a resolver for react-hook-form using class-validator schema validation
 * @param {ClassConstructor<Schema>} schema - The class-validator schema to validate against
 * @param {Object} schemaOptions - Additional schema validation options
 * @param {Object} resolverOptions - Additional resolver configuration
 * @param {string} [resolverOptions.mode='async'] - Validation mode
 * @returns {Resolver<Schema>} A resolver function compatible with react-hook-form
 * @example
 * class Schema {
 *   @Matches(/^\w+$/)
 *   @Length(3, 30)
 *   username: string;
 *   age: number
 * }
 *
 * useForm({
 *   resolver: classValidatorResolver(Schema)
 * });
 */
export function classValidatorResolver<Schema extends Record<string, any>>(
  schema: ClassConstructor<Schema>,
  schemaOptions: {
    validator?: ValidatorOptions;
    transformer?: ClassTransformOptions;
  } = {},
  resolverOptions: { mode?: 'async' | 'sync'; raw?: boolean } = {},
): Resolver<Schema> {
  return async (values, _, options) => {
    const { transformer, validator } = schemaOptions;
    const data = plainToClass(schema, values, transformer);

    const rawErrors = await (resolverOptions.mode === 'sync'
      ? validateSync
      : validate)(data, validator);

    if (rawErrors.length) {
      return {
        values: {},
        errors: toNestErrors(
          parseErrorSchema(
            rawErrors,
            !options.shouldUseNativeValidation &&
              options.criteriaMode === 'all',
          ),
          options,
        ),
      };
    }

    options.shouldUseNativeValidation && validateFieldsNatively({}, options);

    return {
      values: resolverOptions.raw ? Object.assign({}, values) : data,
      errors: {},
    };
  };
}
