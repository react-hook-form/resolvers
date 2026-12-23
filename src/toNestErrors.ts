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
  const errorPaths = Object.keys(errors)
    .map((path) => ({ path, depth: getPathDepth(path) }))
    .sort((a, b) => a.depth - b.depth);
  for (const { path } of errorPaths) {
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
      set(fieldErrors, path, error);
    }
  }

  return fieldErrors;
};

// An object-level error must be set before the errors nested below it,
// otherwise `set` replaces the nested object. Depth counts path segments the
// same way react-hook-form's `set` splits them, so both issue orders produce
// the same nested errors.
const getPathDepth = (path: string) =>
  path.split(/[.[\]'"]/).filter(Boolean).length;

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
