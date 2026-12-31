import {
  FieldError,
  FieldErrors,
  FieldValues,
  Ref,
  ResolverOptions,
  get,
} from 'react-hook-form';

const setCustomValidity = (
  ref: Ref,
  fieldPath: string,
  errors: FieldErrors,
) => {
  if (ref && 'reportValidity' in ref) {
    // Yup reports array indices as contacts[0].email, while RHF registers contacts.0.email.
    const error: FieldError | undefined =
      errors[fieldPath] ??
      get(errors, fieldPath) ??
      errors[fieldPath.replace(/\.(\d+)(?=\.|\[\d+\]|$)/g, '[$1]')];
    ref.setCustomValidity((error && error.message) || '');

    ref.reportValidity();
  }
};

// Native validation (web only)
export const validateFieldsNatively = <TFieldValues extends FieldValues>(
  errors: FieldErrors,
  options: ResolverOptions<TFieldValues>,
): void => {
  const fieldPaths: string[] = options.names || Object.keys(options.fields);
  fieldPaths.forEach((fieldPath) => {
    const field = options.names
      ? get(options.fields, fieldPath)
      : options.fields[fieldPath];
    if (field && field.ref && 'reportValidity' in field.ref) {
      setCustomValidity(field.ref, fieldPath, errors);
    } else if (field && field.refs) {
      field.refs.forEach((ref: HTMLInputElement) =>
        setCustomValidity(ref, fieldPath, errors),
      );
    }
  });
};
