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
// passes its internal form values by reference. Validate a structural copy so
// non-cloneable fields pass through and untouched references and prototypes
// survive, then return the original for every unchanged subtree.
class CloneState {
  clones = new WeakMap<object, unknown>();
  originals = new WeakMap<object, object>();
  snapshots = new WeakMap<object, Map<PropertyKey, unknown>>();
  changed = new WeakMap<object, boolean>();
  checking = new Set<object>();
  built = new WeakMap<object, unknown>();
}

const setOwn = (
  object: object,
  key: PropertyKey,
  value: unknown,
  enumerable = true,
) =>
  Object.defineProperty(object, key, {
    value,
    enumerable,
    writable: true,
    configurable: true,
  });

const BOXED_TAGS = new Set([
  '[object String]',
  '[object Number]',
  '[object Boolean]',
  '[object BigInt]',
  '[object Symbol]',
]);

const isIndexKey = (key: PropertyKey) =>
  typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key);

const isObject = (value: unknown): value is Record<PropertyKey, unknown> =>
  value !== null && typeof value === 'object';

const tagOf = (value: object) => Object.prototype.toString.call(value);

const ownEnumerableKeys = (value: object): PropertyKey[] => {
  const keys: PropertyKey[] = Object.keys(value);
  for (const symbol of Object.getOwnPropertySymbols(value)) {
    if (Object.prototype.propertyIsEnumerable.call(value, symbol)) {
      keys.push(symbol);
    }
  }
  return keys;
};

const boxedSkip = (value: object, tag: string) => {
  if (tag === '[object String]') {
    const length = (value as { length: number }).length;
    return (key: PropertyKey) => isIndexKey(key) && Number(key) < length;
  }
  return undefined;
};

const boxedValue = (value: object) =>
  (value as { valueOf(): unknown }).valueOf();

const cloneBoxed = (value: object, tag: string) => {
  const primitive = boxedValue(value);
  switch (tag) {
    case '[object String]':
      return new String(primitive);
    case '[object Number]':
      return new Number(primitive);
    case '[object Boolean]':
      return new Boolean(primitive);
    default:
      return Object(primitive);
  }
};

const cloneBlob = (value: Blob) => {
  if (tagOf(value) === '[object File]' && typeof File !== 'undefined') {
    const file = value as File;
    return new File([value], file.name, {
      type: file.type,
      lastModified: file.lastModified,
    });
  }
  return value.slice(0, value.size, value.type);
};

const createShell = (source: object, tag: string): object => {
  let clone: object;
  if (tag === '[object Array]') {
    clone = new Array<unknown>((source as unknown[]).length);
  } else if (tag === '[object Date]') {
    clone = new Date(Date.prototype.getTime.call(source));
  } else if (tag === '[object RegExp]') {
    const value = source as RegExp;
    const copy = new RegExp(value.source, value.flags);
    copy.lastIndex = value.lastIndex;
    clone = copy;
  } else if (tag === '[object Error]') {
    const message = (source as Error).message;
    clone = new Error(typeof message === 'string' ? message : undefined);
  } else if (tag === '[object Map]') {
    clone = new Map(source as unknown as Map<unknown, unknown>);
  } else if (tag === '[object Set]') {
    clone = new Set(source as unknown as Set<unknown>);
  } else if (BOXED_TAGS.has(tag)) {
    clone = cloneBoxed(source, tag);
  } else if (tag === '[object Blob]' || tag === '[object File]') {
    clone = cloneBlob(source as Blob);
  } else {
    clone = Object.create(Object.getPrototypeOf(source)) as object;
  }
  const proto = Object.getPrototypeOf(source);
  if (Object.getPrototypeOf(clone) !== proto) {
    Object.setPrototypeOf(clone, proto);
  }
  return clone;
};

const cloneProps = (
  source: object,
  target: object,
  state: CloneState,
  error: boolean,
) => {
  if (error) {
    for (const key of Reflect.ownKeys(target)) {
      delete (target as Record<PropertyKey, unknown>)[key];
    }
  }
  const skip = error ? undefined : boxedSkip(source, tagOf(source));
  const snapshot = new Map<PropertyKey, unknown>();
  const keys = error ? Reflect.ownKeys(source) : ownEnumerableKeys(source);
  for (const key of keys) {
    if (skip?.(key)) {
      continue;
    }
    let value: unknown;
    let enumerable = true;
    if (error) {
      const descriptor = Object.getOwnPropertyDescriptor(source, key);
      if (!descriptor) {
        continue;
      }
      enumerable = descriptor.enumerable ?? true;
      value =
        'value' in descriptor
          ? descriptor.value
          : (source as Record<PropertyKey, unknown>)[key];
    } else {
      value = (source as Record<PropertyKey, unknown>)[key];
    }
    snapshot.set(key, value);
    setOwn(target, key, cloneValues(value, state), enumerable);
  }
  state.snapshots.set(target, snapshot);
};

const cloneValues = <T>(value: T, state: CloneState): T => {
  if (!isObject(value)) {
    return value;
  }
  if (state.clones.has(value)) {
    return state.clones.get(value) as T;
  }
  const tag = tagOf(value);
  const clone = createShell(value, tag);
  state.clones.set(value, clone);
  state.originals.set(clone, value);
  cloneProps(value, clone, state, tag === '[object Error]');
  return clone as T;
};

const sameIntrinsic = (
  original: object,
  cloned: object,
  tag: string,
): boolean => {
  if (tag === '[object Array]') {
    return (original as unknown[]).length === (cloned as unknown[]).length;
  }
  if (tag === '[object Date]') {
    return Object.is(
      Date.prototype.getTime.call(original),
      Date.prototype.getTime.call(cloned),
    );
  }
  if (tag === '[object RegExp]') {
    const left = original as RegExp;
    const right = cloned as RegExp;
    return (
      left.source === right.source &&
      left.flags === right.flags &&
      Object.is(left.lastIndex, right.lastIndex)
    );
  }
  if (tag === '[object Map]') {
    const left = original as Map<unknown, unknown>;
    const right = cloned as Map<unknown, unknown>;
    return left.size === right.size;
  }
  if (tag === '[object Set]') {
    const left = original as Set<unknown>;
    const right = cloned as Set<unknown>;
    return left.size === right.size;
  }
  if (BOXED_TAGS.has(tag)) {
    return Object.is(boxedValue(original), boxedValue(cloned));
  }
  if (tag === '[object Blob]' || tag === '[object File]') {
    const left = original as Blob;
    const right = cloned as Blob;
    if (left.size !== right.size || left.type !== right.type) {
      return false;
    }
    if (tag === '[object File]') {
      const a = original as File;
      const b = cloned as File;
      return a.name === b.name && Object.is(a.lastModified, b.lastModified);
    }
    return true;
  }
  return true;
};

const propsChanged = (
  cloned: object,
  state: CloneState,
  error: boolean,
  skip?: (key: PropertyKey) => boolean,
): boolean => {
  const snapshot = state.snapshots.get(cloned);
  if (!snapshot) {
    return true;
  }
  const keys = error ? Reflect.ownKeys(cloned) : ownEnumerableKeys(cloned);
  let seen = 0;
  for (const key of keys) {
    if (skip?.(key)) {
      continue;
    }
    seen += 1;
    if (
      !snapshot.has(key) ||
      hasChanges(
        snapshot.get(key),
        (cloned as Record<PropertyKey, unknown>)[key],
        state,
      )
    ) {
      return true;
    }
  }
  return seen !== snapshot.size;
};

const hasChanges = (
  original: unknown,
  cloned: unknown,
  state: CloneState,
): boolean => {
  if (Object.is(original, cloned)) {
    return false;
  }
  if (!isObject(original) || !isObject(cloned)) {
    return true;
  }
  if (state.originals.get(cloned) !== original) {
    return true;
  }
  const memo = state.changed.get(cloned);
  if (memo !== undefined) {
    return memo;
  }
  if (state.checking.has(cloned)) {
    return false;
  }
  state.checking.add(cloned);
  const tag = tagOf(original);
  const error = tag === '[object Error]';
  const changed =
    !sameIntrinsic(original, cloned, tag) ||
    propsChanged(
      cloned,
      state,
      error,
      error ? undefined : boxedSkip(original, tag),
    );
  state.checking.delete(cloned);
  if (changed) {
    state.changed.set(cloned, true);
  }
  return changed;
};

const buildProps = (
  cloned: object,
  target: object,
  state: CloneState,
  error: boolean,
) => {
  const snapshot = state.snapshots.get(cloned);
  if (!snapshot) {
    return;
  }
  if (error) {
    for (const key of Reflect.ownKeys(target)) {
      delete (target as Record<PropertyKey, unknown>)[key];
    }
  }
  const skip = error ? undefined : boxedSkip(cloned, tagOf(cloned));
  const keys = error ? Reflect.ownKeys(cloned) : ownEnumerableKeys(cloned);
  for (const key of keys) {
    if (skip?.(key)) {
      continue;
    }
    const clonedValue = (cloned as Record<PropertyKey, unknown>)[key];
    const value = snapshot.has(key)
      ? buildResult(snapshot.get(key), clonedValue, state)
      : clonedValue;
    const descriptor = error
      ? Object.getOwnPropertyDescriptor(cloned, key)
      : undefined;
    setOwn(target, key, value, descriptor?.enumerable ?? true);
  }
};

const buildPair = (
  original: object,
  cloned: object,
  state: CloneState,
): object => {
  const tag = tagOf(original);
  const result = createShell(cloned, tag);
  state.built.set(cloned, result);
  buildProps(cloned, result, state, tag === '[object Error]');
  return result;
};

const buildResult = (
  original: unknown,
  cloned: unknown,
  state: CloneState,
): unknown => {
  if (Object.is(original, cloned)) {
    return original;
  }
  if (!isObject(original) || !isObject(cloned)) {
    return cloned;
  }
  if (state.originals.get(cloned) !== original) {
    return cloned;
  }
  if (!hasChanges(original, cloned, state)) {
    return original;
  }
  if (state.built.has(cloned)) {
    return state.built.get(cloned);
  }
  return buildPair(original, cloned, state);
};

export const ataResolver: Resolver = (
  schema,
  schemaOptions,
  resolverOptions = {},
) => {
  const validator = new Validator(schema, schemaOptions);
  return async (values, _, options) => {
    const state = new CloneState();
    const parsedValues = cloneValues(values, state);
    const result = validator.validate(parsedValues);

    if (result.valid && options.shouldUseNativeValidation) {
      validateFieldsNatively({}, options);
    }

    return result.valid
      ? {
          values: resolverOptions.raw
            ? Object.assign({}, values)
            : (buildResult(values, parsedValues, state) as typeof values),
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
