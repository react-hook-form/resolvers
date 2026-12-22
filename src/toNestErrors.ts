import {
  Field,
  FieldErrors,
  FieldValues,
  InternalFieldName,
  ResolverOptions,
  get,
  set,
} from 'react-hook-form';
import { validateFieldsNatively } from './validateFieldsNatively';

export const toNestErrors = <TFieldValues extends FieldValues>(
  errors: FieldErrors,
  options: ResolverOptions<TFieldValues>,
): FieldErrors<TFieldValues> => {
  options.shouldUseNativeValidation && validateFieldsNatively(errors, options);

  const fieldErrors = {} as FieldErrors<TFieldValues>;
  const fieldArrayPaths = getFieldArrayPaths(
    options.names || Object.keys(errors),
  );
  for (const path in errors) {
    const field = get(options.fields, path) as Field['_f'] | undefined;
    // Radio/checkbox fields keep a placeholder `ref` (`{ name, type }`) and
    // store the actual DOM elements in `refs`, matching react-hook-form's
    // own `validateField` behavior for built-in validation.
    const error = Object.assign(errors[path] || {}, {
      ref: field && field.refs ? field.refs[0] : field && field.ref,
    });

    if (fieldArrayPaths.has(escapeBrackets(path))) {
      const fieldArrayErrors = Object.assign({}, get(fieldErrors, path));

      set(fieldArrayErrors, 'root', error);
      set(fieldErrors, path, fieldArrayErrors);
    } else {
      // Keep nested field errors already set under this path, so the result
      // doesn't depend on whether the object error comes before or after them.
      set(
        fieldErrors,
        path,
        Object.assign(
          getNestedErrors(errors, path, get(fieldErrors, path)),
          error,
        ),
      );
    }
  }

  return fieldErrors;
};

// Picks the entries of `existing` that were set for a field below `path`. What
// is already at `path` can also be metadata of a parent error, e.g. its
// `message` when a field is called `message`, which must not be copied.
const getNestedErrors = (
  errors: FieldErrors,
  path: InternalFieldName,
  existing: unknown,
) => {
  const nestedErrors: Record<string, unknown> = {};
  if (existing && typeof existing === 'object') {
    const prefix = `${escapeBrackets(path)}.`;
    for (const name in errors) {
      const nestedPath = escapeBrackets(name);
      if (nestedPath.startsWith(prefix)) {
        const key = nestedPath.slice(prefix.length).split('.')[0];
        const nestedError = (existing as Record<string, unknown>)[key];
        if (nestedError && typeof nestedError === 'object') {
          nestedErrors[key] = nestedError;
        }
      }
    }
  }
  return nestedErrors;
};

// Collects every path that is followed by `.<digit>` in one of the names,
// i.e. every name that is a field array. Building the set once keeps the
// lookup for each error constant, instead of rescanning every registered
// name for every error.
const getFieldArrayPaths = (names: InternalFieldName[]) => {
  const paths = new Set<string>();
  for (const name of names) {
    const path = escapeBrackets(name);
    for (let i = path.indexOf('.'); i !== -1; i = path.indexOf('.', i + 1)) {
      const next = path.charCodeAt(i + 1);
      if (next >= 48 && next <= 57) {
        paths.add(path.slice(0, i));
      }
    }
  }
  return paths;
};

// Removes brackets to match react-hook-form's `set` method behavior.
function escapeBrackets(input: string): string {
  return input.replace(/\[(\d+)]/g, '.$1').replace(/[[\]]/g, '');
}
