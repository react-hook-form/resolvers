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
// passes its internal form values by reference. Validate a structural copy of
// plain objects and arrays so non-cloneable fields pass through and untouched
// references and prototypes survive, then return the original for every
// unchanged subtree. Other objects (class instances, built-ins) are passed
// through by reference, so their prototypes and internal slots stay intact.
class CloneState {
  clones = new WeakMap<object, unknown>();
  originals = new WeakMap<object, object>();
  snapshots = new WeakMap<object, Map<PropertyKey, SnapshotEntry>>();
  changed = new WeakMap<object, boolean>();
  checking = new Set<object>();
  built = new WeakMap<object, unknown>();
}

type SnapshotEntry =
  | { kind: 'value'; value: unknown }
  | {
      kind: 'accessor';
      get?: () => unknown;
      set?: (value: unknown) => void;
    };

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

const isPlainObject = (value: object) => {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const isStructural = (value: unknown): value is object =>
  value !== null &&
  typeof value === 'object' &&
  (Array.isArray(value) || isPlainObject(value));

const ownEnumerableKeys = (value: object): PropertyKey[] => {
  const keys: PropertyKey[] = Object.keys(value);
  for (const symbol of Object.getOwnPropertySymbols(value)) {
    if (Object.prototype.propertyIsEnumerable.call(value, symbol)) {
      keys.push(symbol);
    }
  }
  return keys;
};

const createShell = (source: object): object => {
  if (!Array.isArray(source)) {
    return Object.create(Object.getPrototypeOf(source)) as object;
  }
  const clone = new Array<unknown>(source.length);
  const prototype = Object.getPrototypeOf(source);
  if (prototype !== Array.prototype) {
    Object.setPrototypeOf(clone, prototype);
  }
  return clone;
};

const cloneProps = (source: object, target: object, state: CloneState) => {
  const snapshot = new Map<PropertyKey, SnapshotEntry>();
  for (const key of ownEnumerableKeys(source)) {
    const descriptor = Object.getOwnPropertyDescriptor(source, key);
    if (descriptor && 'value' in descriptor) {
      snapshot.set(key, { kind: 'value', value: descriptor.value });
      setOwn(target, key, cloneValues(descriptor.value, state));
      continue;
    }
    try {
      const value = (source as Record<PropertyKey, unknown>)[key];
      snapshot.set(key, { kind: 'value', value });
      setOwn(target, key, cloneValues(value, state));
    } catch {
      // Keep a throwing getter on the copy instead of reading it during
      // cloning, so fields outside the schema still validate.
      Object.defineProperty(target, key, {
        get: descriptor?.get,
        set: descriptor?.set,
        enumerable: true,
        configurable: true,
      });
      snapshot.set(key, {
        kind: 'accessor',
        get: descriptor?.get,
        set: descriptor?.set,
      });
    }
  }
  state.snapshots.set(target, snapshot);
};

const cloneValues = <T>(value: T, state: CloneState): T => {
  if (!isStructural(value)) {
    return value;
  }
  if (state.clones.has(value)) {
    return state.clones.get(value) as T;
  }
  const clone = createShell(value);
  state.clones.set(value, clone);
  state.originals.set(clone, value);
  cloneProps(value, clone, state);
  return clone as T;
};

const propsChanged = (
  cloned: object,
  snapshot: Map<PropertyKey, SnapshotEntry>,
  state: CloneState,
): boolean => {
  const keys = ownEnumerableKeys(cloned);
  if (keys.length !== snapshot.size) {
    return true;
  }
  for (const key of keys) {
    const entry = snapshot.get(key);
    const current = Object.getOwnPropertyDescriptor(cloned, key);
    if (!entry || !current) {
      return true;
    }
    if (entry.kind === 'accessor') {
      if (
        'value' in current ||
        current.get !== entry.get ||
        current.set !== entry.set
      ) {
        return true;
      }
      continue;
    }
    if (
      !('value' in current) ||
      hasChanges(entry.value, current.value, state)
    ) {
      return true;
    }
  }
  return false;
};

const hasChanges = (
  original: unknown,
  cloned: unknown,
  state: CloneState,
): boolean => {
  if (Object.is(original, cloned)) {
    return false;
  }
  if (!isStructural(original) || !isStructural(cloned)) {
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
  const snapshot = state.snapshots.get(cloned);
  if (!snapshot) {
    return true;
  }
  state.checking.add(cloned);
  const changed =
    (Array.isArray(original) &&
      original.length !== (cloned as unknown[]).length) ||
    propsChanged(cloned, snapshot, state);
  state.checking.delete(cloned);
  if (changed) {
    state.changed.set(cloned, true);
  }
  return changed;
};

const buildProps = (cloned: object, target: object, state: CloneState) => {
  const snapshot = state.snapshots.get(cloned);
  if (!snapshot) {
    return;
  }
  for (const key of ownEnumerableKeys(cloned)) {
    const descriptor = Object.getOwnPropertyDescriptor(cloned, key);
    if (!descriptor) {
      continue;
    }
    const entry = snapshot.get(key);
    if (!('value' in descriptor)) {
      Object.defineProperty(target, key, {
        get: descriptor.get,
        set: descriptor.set,
        enumerable: true,
        configurable: true,
      });
      continue;
    }
    const value =
      entry?.kind === 'value'
        ? buildResult(entry.value, descriptor.value, state)
        : descriptor.value;
    setOwn(target, key, value);
  }
};

const buildPair = (cloned: object, state: CloneState): object => {
  const result = createShell(cloned);
  state.built.set(cloned, result);
  buildProps(cloned, result, state);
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
  if (!isStructural(original) || !isStructural(cloned)) {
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
  return buildPair(cloned, state);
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
