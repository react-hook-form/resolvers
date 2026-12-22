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

// ata-validator rewrites the object passed to `validate` in place (for
// `useDefaults`, `removeAdditional`, or `coerceTypes`), and react-hook-form
// passes its internal form values by reference. Validate a recursive copy of
// plain objects and arrays instead; other values are passed through by
// reference.
const copyPlain = (
  value: unknown,
  seen = new WeakMap<object, unknown>(),
): unknown => {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  const isArray = Array.isArray(value);
  const prototype = Object.getPrototypeOf(value);
  const isPlain =
    (isArray && prototype === Array.prototype) ||
    prototype === Object.prototype ||
    prototype === null;
  if (!isPlain) {
    return value;
  }
  const existing = seen.get(value);
  if (existing) {
    return existing;
  }
  const copy: object = isArray
    ? new Array((value as unknown[]).length)
    : Object.create(prototype);
  seen.set(value, copy);
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor) {
      continue;
    }
    if ('value' in descriptor) {
      Object.defineProperty(copy, key, {
        value: copyPlain(descriptor.value, seen),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    } else {
      Object.defineProperty(copy, key, {
        get: descriptor.get,
        set: descriptor.set,
        enumerable: true,
        configurable: true,
      });
    }
  }
  return copy;
};

export const ataResolver: Resolver = (
  schema,
  schemaOptions,
  resolverOptions = {},
) => {
  const validator = new Validator(schema, schemaOptions);
  return async (values, _, options) => {
    const parsedValues = copyPlain(values) as typeof values;
    const result = validator.validate(parsedValues);

    if (result.valid && options.shouldUseNativeValidation) {
      validateFieldsNatively({}, options);
    }

    return result.valid
      ? {
          values: resolverOptions.raw
            ? Object.assign({}, values)
            : parsedValues,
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
