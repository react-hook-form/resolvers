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

const hasOwn = (object: object, key: PropertyKey) =>
  Object.prototype.hasOwnProperty.call(object, key);

const setOwn = (object: object, key: string, value: unknown) => {
  Object.defineProperty(object, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
};

const isCloneableObject = (value: unknown): value is Record<string, unknown> =>
  value !== null &&
  typeof value === 'object' &&
  Object.prototype.toString.call(value) === '[object Object]';

const cloneValues = <T>(value: T, seen: WeakMap<object, unknown>): T => {
  if (Array.isArray(value)) {
    const existing = seen.get(value);
    if (existing) {
      return existing as T;
    }

    const clone: unknown[] = new Array(value.length);
    seen.set(value, clone);

    for (let index = 0; index < value.length; index += 1) {
      if (hasOwn(value, index)) {
        clone[index] = cloneValues(value[index], seen);
      }
    }

    return clone as T;
  }

  if (isCloneableObject(value)) {
    const existing = seen.get(value);
    if (existing) {
      return existing as T;
    }

    const clone = Object.create(Object.getPrototypeOf(value)) as Record<
      string,
      unknown
    >;
    seen.set(value, clone);

    for (const key of Object.keys(value)) {
      setOwn(clone, key, cloneValues(value[key], seen));
    }

    return clone as T;
  }

  return value;
};

const reconcileValues = (
  original: unknown,
  cloned: unknown,
  seen: WeakMap<object, unknown>,
): unknown => {
  if (Object.is(original, cloned)) {
    return original;
  }

  if (Array.isArray(original) && Array.isArray(cloned)) {
    if (seen.has(cloned)) {
      return seen.get(cloned);
    }

    seen.set(cloned, cloned);
    let changed = original.length !== cloned.length;

    for (let index = 0; index < cloned.length; index += 1) {
      const inOriginal = hasOwn(original, index);
      const inClone = hasOwn(cloned, index);

      if (!inOriginal || !inClone) {
        changed = changed || inOriginal !== inClone;
        continue;
      }

      const merged = reconcileValues(original[index], cloned[index], seen);
      cloned[index] = merged;

      if (!Object.is(merged, original[index])) {
        changed = true;
      }
    }

    if (!changed) {
      seen.set(cloned, original);
      return original;
    }

    return cloned;
  }

  if (isCloneableObject(original) && isCloneableObject(cloned)) {
    if (seen.has(cloned)) {
      return seen.get(cloned);
    }

    seen.set(cloned, cloned);
    const originalKeys = Object.keys(original);
    const clonedKeys = Object.keys(cloned);
    let changed = originalKeys.length !== clonedKeys.length;

    for (const key of clonedKeys) {
      if (!hasOwn(original, key)) {
        changed = true;
        continue;
      }

      const merged = reconcileValues(original[key], cloned[key], seen);
      setOwn(cloned, key, merged);

      if (!Object.is(merged, original[key])) {
        changed = true;
      }
    }

    if (!changed) {
      seen.set(cloned, original);
      return original;
    }

    return cloned;
  }

  return cloned;
};

export const ataResolver: Resolver = (
  schema,
  schemaOptions,
  resolverOptions = {},
) => {
  const validator = new Validator(schema, schemaOptions);
  return async (values, _, options) => {
    // ata-validator mutates the object passed to `validate` in place (e.g. to
    // apply `useDefaults`, `removeAdditional`, or `coerceTypes`). Validate a
    // structural clone so non-cloneable values pass through, custom prototypes
    // survive, and untouched objects keep their original references.
    const parsedValues = cloneValues(values, new WeakMap());
    const result = validator.validate(parsedValues);

    if (result.valid && options.shouldUseNativeValidation) {
      validateFieldsNatively({}, options);
    }

    return result.valid
      ? {
          values: resolverOptions.raw
            ? Object.assign({}, values)
            : (reconcileValues(
                values,
                parsedValues,
                new WeakMap(),
              ) as typeof values),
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
