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
  // A parent error must be set before the errors nested below it, otherwise
  // `set` replaces the nested object. For consistently formatted paths the
  // parent is always shorter than its descendants.
  const errorPaths = Object.keys(errors).sort((a, b) => a.length - b.length);
  for (const path of errorPaths) {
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

// Only a full numeric segment is an array index. A field like user.2faCode
// belongs to an object. Collect the array paths once for constant-time
// lookup per error.
const getFieldArrayPaths = (names: InternalFieldName[]) => {
  const paths = new Set<string>();
  const indexPattern = /\.\d+(?=\.|$)/g;
  for (const name of names) {
    const path = escapeBrackets(name);
    let match = indexPattern.exec(path);
    while (match) {
      paths.add(path.slice(0, match.index));
      match = indexPattern.exec(path);
    }
  }
  return paths;
};

// Removes brackets to match react-hook-form's `set` method behavior.
function escapeBrackets(input: string): string {
  return input.replace(/\[(\d+)]/g, '.$1').replace(/[[\]]/g, '');
}
