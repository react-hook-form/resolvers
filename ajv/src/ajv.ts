import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import Ajv, { DefinedError, ValidationError } from 'ajv';
import ajvErrors from 'ajv-errors';
import addFormats from 'ajv-formats';
import { FieldError, appendErrors } from 'react-hook-form';
import { AjvError, Resolver } from './types';

const parseErrorSchema = (
  ajvErrors: AjvError[],
  validateAllFieldCriteria: boolean,
) => {
  // A null-prototype object avoids false-positive hits from inherited
  // members (e.g. `toString`, `constructor`) when a field is named after
  // one of them — a plain `{}` would make `!parsedErrors[path]` truthy-skip
  // those paths and silently drop their errors.
  const parsedErrors: Record<string, FieldError> = Object.create(null);

  const addError = (path: string, error: AjvError) => {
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
  };

  type PendingField = { parent: string; name: string; error: AjvError };
  let numericFields: PendingField[] | undefined;
  let metadataFields: PendingField[] | undefined;

  const reduceError = (error: AjvError) => {
    const pathSegments = error.instancePath
      .split('/')
      .slice(1)
      .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'));

    // These keywords report the parent object in instancePath.
    if (error.keyword === 'required' || error.keyword === 'dependencies') {
      pathSegments.push(error.params.missingProperty);
    } else if (error.keyword === 'additionalProperties') {
      const name = error.params.additionalProperty;
      // Keep the parent error if RHF would split or reject the name, or
      // clear it on submit as a top-level `root` error.
      if (
        name &&
        !/[.[\]'"]/.test(name) &&
        name !== '__proto__' &&
        name !== 'constructor' &&
        name !== 'prototype' &&
        !(name === 'root' && pathSegments.length === 0)
      ) {
        pathSegments.push(name);
      }
    }

    // A conflicting sibling or parent may be reported later by Ajv.
    if (pathSegments.length > 1) {
      const name = pathSegments[pathSegments.length - 1];
      const numeric = !Number.isNaN(+name);
      if (numeric || /^(message|type|types|ref|root)$/.test(name)) {
        pathSegments.pop();
        const fields = numeric
          ? (numericFields ??= [])
          : (metadataFields ??= []);
        fields.push({ parent: pathSegments.join('.'), name, error });
        return;
      }
    }

    addError(pathSegments.join('.'), error);
  };

  for (let index = 0; index < ajvErrors.length; index += 1) {
    const error = ajvErrors[index];

    if (error.keyword === 'errorMessage') {
      error.params.errors.forEach((originalError) => {
        originalError.message = error.message;
        reduceError(originalError);
      });
    } else {
      reduceError(error);
    }
  }

  // RHF creates an array for numeric segments. Falling back to the parent
  // when a sibling is named `length` keeps it an object instead.
  numericFields?.forEach(({ parent, name, error }) => {
    addError(
      parsedErrors[`${parent}.length`] ? parent : `${parent}.${name}`,
      error,
    );
  });

  // Never replace a parent's FieldError metadata with a child FieldError.
  metadataFields?.forEach(({ parent, name, error }) => {
    addError(parsedErrors[parent] ? parent : `${parent}.${name}`, error);
  });

  return parsedErrors;
};

/**
 * Creates a resolver for react-hook-form using Ajv schema validation
 * @param {Schema} schema - The Ajv schema to validate against
 * @param {Object} schemaOptions - Additional schema validation options
 * @param {Object} resolverOptions - Additional resolver configuration
 * @param {string} [resolverOptions.mode='async'] - Validation mode
 * @returns {Resolver<Schema>} A resolver function compatible with react-hook-form
 * @example
 * const schema = ajv.compile({
 *   type: 'object',
 *   properties: {
 *     name: { type: 'string' },
 *     age: { type: 'number' }
 *   }
 * });
 *
 * useForm({
 *   resolver: ajvResolver(schema)
 * });
 */
export const ajvResolver: Resolver =
  (schema, schemaOptions, resolverOptions = {}) =>
  async (values, _, options) => {
    const ajv = new Ajv(
      Object.assign(
        {},
        {
          allErrors: true,
          validateSchema: true,
        },
        schemaOptions,
      ),
    );

    ajvErrors(ajv);
    addFormats(ajv);

    const validate = ajv.compile(
      Object.assign(
        { $async: resolverOptions && resolverOptions.mode === 'async' },
        schema,
      ),
    );

    // Ajv mutates the object passed to `validate` in place (e.g. to apply
    // `useDefaults`, `removeAdditional`, or `coerceTypes`). Validating a
    // clone keeps those mutations from leaking into react-hook-form's
    // internal form values, which are passed in by reference.
    const parsedValues = structuredClone(values);
    let valid;
    let errors;
    try {
      valid = await validate(parsedValues);
      errors = validate.errors;
    } catch (error) {
      if (!(error instanceof ValidationError)) {
        throw error;
      }
      errors = error.errors;
    }

    if (valid && options.shouldUseNativeValidation) {
      validateFieldsNatively({}, options);
    }

    return valid
      ? { values: parsedValues, errors: {} }
      : {
          values: {},
          errors: toNestErrors(
            parseErrorSchema(
              errors as DefinedError[],
              !options.shouldUseNativeValidation &&
                options.criteriaMode === 'all',
            ),
            options,
          ),
        };
  };
