import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import { FieldError, Resolver, appendErrors } from 'react-hook-form';
import type { Static, StaticDecode, TObject, TProperties } from 'typebox';
import { Validator } from 'typebox/compile';
import type { TLocalizedValidationError } from 'typebox/error';
import { Locale } from 'typebox/system';
import { Value } from 'typebox/value';

// TypeBox reports missing properties on the parent object; split the error into
// one per missing field so each one lands on its own path, re-localizing the
// message for that single property.
function toFieldErrors(
  error: TLocalizedValidationError,
  param: 'requiredProperties' | 'dependencies',
  properties: string[],
) {
  return properties.map((property) => {
    const single = {
      ...error,
      instancePath: `${error.instancePath}/${property.replace(/~/g, '~0').replace(/\//g, '~1')}`,
      params: { ...error.params, [param]: [property] },
    } as TLocalizedValidationError;
    return { ...single, message: Locale.Get()(single) };
  });
}

function expandMissingPropertyErrors(
  errors: TLocalizedValidationError[],
  values: unknown,
): TLocalizedValidationError[] {
  return errors.flatMap((error, index) => {
    if (error.keyword === 'required') {
      return toFieldErrors(
        error,
        'requiredProperties',
        error.params.requiredProperties,
      );
    }

    if (
      error.keyword === 'dependencies' ||
      error.keyword === 'dependentRequired'
    ) {
      // `dependentRequired` repeats the same error once per missing property
      const previous = errors[index - 1];
      if (
        previous?.keyword === 'dependentRequired' &&
        previous.schemaPath === error.schemaPath &&
        previous.instancePath === error.instancePath &&
        previous.params.property === error.params.property
      ) {
        return [];
      }

      // Unlike `required`, the error also lists the properties that are present
      const parent = error.instancePath
        .split('/')
        .slice(1)
        .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'))
        .reduce<any>((value, key) => value?.[key], values);

      // Older TypeBox versions don't escape `/` and `~` in the path, so the
      // parent may not be found; keep the error as reported
      if (typeof parent !== 'object' || parent === null) {
        return [error];
      }

      return toFieldErrors(
        error,
        'dependencies',
        error.params.dependencies.filter(
          (property) => !Object.prototype.hasOwnProperty.call(parent, property),
        ),
      );
    }

    return [error];
  });
}

function parseErrorSchema(
  _errors: TLocalizedValidationError[],
  validateAllFieldCriteria: boolean,
) {
  // See the matching comment in the zod resolver's `parseZod3Issues`.
  const errors: Record<string, FieldError> = Object.create(null);
  for (const error of _errors) {
    const { keyword: type, message, instancePath } = error;
    const _path = instancePath
      .split('/')
      .slice(1)
      .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'))
      .join('.');

    if (!errors[_path]) {
      errors[_path] = { message, type };
    }

    if (validateAllFieldCriteria) {
      const types = errors[_path].types;
      const messages = types && types[type];

      errors[_path] = appendErrors(
        _path,
        validateAllFieldCriteria,
        errors,
        type,
        messages
          ? ([] as string[]).concat(messages as string[], message)
          : message,
      ) as FieldError;
    }
  }

  return errors;
}

/**
 * Creates a resolver for react-hook-form using Typebox schema validation
 * @param {Schema | Validator<TypeContext, Schema>} schema - The Typebox schema to validate against
 * @param {Object} options - Additional resolver configuration
 * @param {string} [options.mode='async'] - Validation mode
 * @returns {Resolver<Static<Schema, TypeContext>>} A resolver function compatible with react-hook-form
 * @example
 * const schema = Type.Object({
 *   name: Type.String(),
 *   age: Type.Number()
 * });
 *
 * useForm({
 *   resolver: typeboxResolver(schema)
 * });
 *
 * // Custom string formats must be registered with TypeBox's own `Format` registry
 * // before validating, since this resolver validates via `typebox`'s `Value.Errors`:
 * // Format.Set('slug', (value) => /^[a-z0-9-]+$/.test(value));
 */
export function typeboxResolver<
  Schema extends TObject,
  Context,
  TypeContext extends TProperties = Record<never, never>,
>(
  schema: Schema | Validator<TypeContext, Schema>,
): Resolver<
  Static<Schema, TypeContext>,
  Context,
  StaticDecode<Schema, TypeContext>
> {
  return async (values: Static<Schema, TypeContext>, _, options) => {
    const errors = expandMissingPropertyErrors(
      schema instanceof Validator
        ? (schema as Validator<TypeContext, Schema>).Errors(values)
        : Value.Errors(schema, values),
      values,
    );

    if (!errors.length) {
      options.shouldUseNativeValidation && validateFieldsNatively({}, options);

      let decodedValues: unknown = values;

      if (schema instanceof Validator) {
        decodedValues = (schema as Validator<TypeContext, Schema>).Decode(
          values,
        );
      } else if (Value.HasCodec(schema)) {
        decodedValues = Value.Decode(schema, values);
      }

      return {
        errors: {},
        values: decodedValues as StaticDecode<Schema, TypeContext>,
      };
    }

    return {
      values: {},
      errors: toNestErrors(
        parseErrorSchema(
          errors,
          !options.shouldUseNativeValidation && options.criteriaMode === 'all',
        ),
        options,
      ),
    };
  };
}
