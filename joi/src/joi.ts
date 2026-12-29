import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import type { ValidationError } from 'joi';
import { FieldError, appendErrors } from 'react-hook-form';
import { Resolver } from './types';

const parseErrorSchema = (
  error: ValidationError,
  validateAllFieldCriteria: boolean,
) =>
  error.details.length
    ? // A null-prototype accumulator avoids false-positive hits from
      // inherited members (e.g. `toString`, `constructor`) when a field is
      // named after one of them — a plain `{}` would make `!previous[_path]`
      // truthy-skip those paths and silently drop their errors.
      error.details.reduce<Record<string, FieldError>>((previous, error) => {
        const _path = error.path.join('.');

        if (!previous[_path]) {
          previous[_path] = { message: error.message, type: error.type };
        }

        if (validateAllFieldCriteria) {
          const types = previous[_path].types;
          const messages = types && types[error.type!];

          previous[_path] = appendErrors(
            _path,
            validateAllFieldCriteria,
            previous,
            error.type,
            messages
              ? ([] as string[]).concat(messages as string[], error.message)
              : error.message,
          ) as FieldError;
        }

        return previous;
      }, Object.create(null))
    : {};

/**
 * Creates a resolver for react-hook-form using Joi schema validation
 * @param {Joi.ObjectSchema<TFieldValues>} schema - The Joi schema to validate against
 * @param {Joi.ValidationOptions} [schemaOptions] - Optional Joi validation options
 * @param {Object} resolverOptions - Additional resolver configuration
 * @param {string} [resolverOptions.mode='async'] - Validation mode
 * @returns {Resolver<TFieldValues>} A resolver function compatible with react-hook-form
 * @example
 * const schema = Joi.object({
 *   name: Joi.string().required(),
 *   age: Joi.number().required()
 * });
 *
 * useForm({
 *   resolver: joiResolver(schema)
 * });
 */
export const joiResolver: Resolver =
  (schema, schemaOptions, resolverOptions = {}) =>
  async (values, context, options) => {
    // Only override the schemaOptions context when the form actually
    // provides one; otherwise an explicit Joi context in schemaOptions
    // would be silently replaced with undefined.
    const _schemaOptions = Object.assign(
      { abortEarly: false },
      schemaOptions,
      context !== undefined ? { context } : null,
    );

    let result: Record<string, any> = {};
    if (resolverOptions.mode === 'sync') {
      result = schema.validate(values, _schemaOptions);
    } else {
      try {
        const validated = await schema.validateAsync(values, _schemaOptions);
        const { warnings, debug, artifacts } = _schemaOptions;
        result.value =
          warnings || debug || (artifacts && 'artifact' in schema)
            ? validated.value
            : validated;
      } catch (e: any) {
        // Only Joi's own errors describe the fields
        if (!e || !e.isJoi) {
          throw e;
        }

        result.error = e;
      }
    }

    if (result.error) {
      return {
        values: {},
        errors: toNestErrors(
          parseErrorSchema(
            result.error,
            !options.shouldUseNativeValidation &&
              options.criteriaMode === 'all',
          ),
          options,
        ),
      };
    }

    options.shouldUseNativeValidation && validateFieldsNatively({}, options);

    return {
      errors: {},
      values: result.value,
    };
  };
