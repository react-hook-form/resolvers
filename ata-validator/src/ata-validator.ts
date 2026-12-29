import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import { ValidationError, Validator } from 'ata-validator';
import { FieldError, appendErrors } from 'react-hook-form';
import { Resolver } from './types';

const parseErrorSchema = (
  ataErrors: ValidationError[],
  validateAllFieldCriteria: boolean,
) => {
  // See the matching comment in the ajv resolver's `parseErrorSchema`.
  const parsedErrors: Record<string, FieldError> = Object.create(null);

  for (let index = 0; index < ataErrors.length; index += 1) {
    const error = ataErrors[index];

    // `instancePath` is a JSON Pointer, so `/` and `~` inside a property
    // name arrive escaped as `~1` and `~0`.
    const pathSegments = error.instancePath
      .split('/')
      .slice(1)
      .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'));

    // `missingProperty` is the raw property name, not a JSON Pointer.
    if (error.keyword === 'required') {
      pathSegments.push(String(error.params.missingProperty));
    }

    const path = pathSegments.join('.');

    if (!parsedErrors[path]) {
      parsedErrors[path] = {
        message: error.message,
        type: error.keyword,
      };
    }

    if (validateAllFieldCriteria) {
      const types = parsedErrors[path].types;
      const messages = types && types[error.keyword];

      parsedErrors[path] = appendErrors(
        path,
        validateAllFieldCriteria,
        parsedErrors,
        error.keyword,
        messages
          ? ([] as string[]).concat(messages as string[], error.message || '')
          : error.message,
      ) as FieldError;
    }
  }

  return parsedErrors;
};

export const ataResolver: Resolver = (
  schema,
  schemaOptions,
  resolverOptions = {},
) => {
  const validator = new Validator(schema, schemaOptions);
  return async (values, _, options) => {
    const result = validator.validate(values);

    if (result.valid && options.shouldUseNativeValidation) {
      validateFieldsNatively({}, options);
    }

    return result.valid
      ? {
          values: resolverOptions.raw ? Object.assign({}, values) : values,
          errors: {},
        }
      : {
          values: {},
          errors: toNestErrors(
            parseErrorSchema(
              result.errors,
              !options.shouldUseNativeValidation &&
                options.criteriaMode === 'all',
            ),
            options,
          ),
        };
  };
};
