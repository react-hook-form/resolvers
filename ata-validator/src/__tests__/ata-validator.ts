import { type FieldValues, createFormControl } from 'react-hook-form';
import { ataResolver } from '..';
import {
  fields,
  invalidData,
  invalidDataWithUndefined,
  schema,
  validData,
} from './__fixtures__/data';

const shouldUseNativeValidation = false;
const hasOwn = (object: object, key: PropertyKey) =>
  Object.prototype.hasOwnProperty.call(object, key);

describe('ataResolver', () => {
  it('should return values from ataResolver when validation pass', async () => {
    expect(
      await ataResolver(schema)(validData, undefined, {
        fields,
        shouldUseNativeValidation,
      }),
    ).toEqual({
      values: validData,
      errors: {},
    });
  });

  it('should return values from ataResolver when validation pass & raw=true', async () => {
    const result = await ataResolver(schema, undefined, { raw: true })(
      validData,
      undefined,
      {
        fields,
        shouldUseNativeValidation,
      },
    );

    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return single error message from ataResolver when validation fails and validateAllFieldCriteria set to false', async () => {
    expect(
      await ataResolver(schema)(invalidData, undefined, {
        fields,
        shouldUseNativeValidation,
      }),
    ).toMatchSnapshot();
  });

  it('should return all the error messages from ataResolver when validation fails and validateAllFieldCriteria set to true', async () => {
    expect(
      await ataResolver(schema)(
        invalidData,
        {},
        { fields, criteriaMode: 'all', shouldUseNativeValidation },
      ),
    ).toMatchSnapshot();
  });

  it('should return all the error messages from ataResolver when requirement fails', async () => {
    expect(
      await ataResolver(schema)({}, undefined, {
        fields,
        shouldUseNativeValidation,
      }),
    ).toMatchSnapshot();
  });

  it('should return all the error messages from ataResolver when some property is undefined', async () => {
    expect(
      await ataResolver(schema)(invalidDataWithUndefined, undefined, {
        fields,
        shouldUseNativeValidation,
      }),
    ).toMatchSnapshot();
  });

  it('should support coerceTypes option', async () => {
    const coerceSchema = {
      type: 'object',
      properties: {
        age: { type: 'integer' },
        active: { type: 'boolean' },
      },
      required: ['age', 'active'],
    };

    const result = await ataResolver(coerceSchema, { coerceTypes: true })(
      { age: '25', active: 'true' },
      undefined,
      { fields, shouldUseNativeValidation },
    );

    expect(result.errors).toEqual({});
  });

  it('should support removeAdditional option', async () => {
    const strictSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
      },
      required: ['name'],
      additionalProperties: false,
    };

    const result = await ataResolver(strictSchema, {
      removeAdditional: true,
    })({ name: 'test', extra: 'field' }, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
  });

  it.each(
    ['a/b', 'a~b', 'a~1b'].flatMap((name) =>
      [false, true].map((required) => ({ name, required })),
    ),
  )(
    'should preserve $name with required=$required',
    async ({ name, required }) => {
      const result = await ataResolver({
        type: 'object',
        properties: { [name]: { type: 'string' } },
        required: [name],
      })(required ? {} : { [name]: 1 }, undefined, {
        fields: {},
        shouldUseNativeValidation,
      });

      expect(Object.keys(result.errors)).toEqual([name]);
      expect(result.errors[name]?.type).toBe(required ? 'required' : 'type');
    },
  );

  it.each([false, true])(
    'should preserve nested escaped paths with required=%s',
    async (required) => {
      const result = await ataResolver({
        type: 'object',
        properties: {
          'parent/~1': {
            type: 'object',
            properties: { 'a~1/b': { type: 'string' } },
            required: ['a~1/b'],
          },
        },
        required: ['parent/~1'],
      })({ 'parent/~1': required ? {} : { 'a~1/b': 1 } }, undefined, {
        fields: {},
        shouldUseNativeValidation,
      });

      expect(result.errors).toEqual({
        'parent/~1': {
          'a~1/b': expect.objectContaining({
            type: required ? 'required' : 'type',
          }),
        },
      });
    },
  );

  it('should not mutate input when defaults are applied', async () => {
    const defaultSchema = {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 3 },
        role: { type: 'string', default: 'user' },
      },
      required: ['name'],
    };

    const validInput = { name: 'abc' };
    const valid = await ataResolver(defaultSchema)(validInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(valid).toEqual({
      errors: {},
      values: { name: 'abc', role: 'user' },
    });
    expect(validInput).toEqual({ name: 'abc' });

    const invalidInput = { name: 'x' };
    const invalid = await ataResolver(defaultSchema)(invalidInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(invalid.errors.name?.type).toBe('minLength');
    expect(invalid.values).toEqual({});
    expect(invalidInput).toEqual({ name: 'x' });

    const noDefaultsInput = { name: 'abc' };
    const noDefaults = await ataResolver(defaultSchema, {
      useDefaults: false,
    })(noDefaultsInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(noDefaults).toEqual({ errors: {}, values: { name: 'abc' } });
    expect(noDefaultsInput).toEqual({ name: 'abc' });
  });

  it('should not mutate input when coerceTypes or removeAdditional are enabled', async () => {
    const coerceSchema = {
      type: 'object',
      properties: {
        age: { type: 'integer' },
        active: { type: 'boolean' },
      },
      required: ['age', 'active'],
    };
    const coerceInput = { age: '25', active: 'true' };
    const coerced = await ataResolver(coerceSchema, { coerceTypes: true })(
      coerceInput,
      undefined,
      { fields, shouldUseNativeValidation },
    );
    expect(coerced).toEqual({
      errors: {},
      values: { age: 25, active: true },
    });
    expect(coerceInput).toEqual({ age: '25', active: 'true' });

    const strictSchema = {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
      additionalProperties: false,
    };
    const strictInput = { name: 'test', extra: 'field' };
    const stripped = await ataResolver(strictSchema, {
      removeAdditional: true,
    })(strictInput, undefined, { fields, shouldUseNativeValidation });
    expect(stripped).toEqual({ errors: {}, values: { name: 'test' } });
    expect(strictInput).toEqual({ name: 'test', extra: 'field' });

    const rawInput = { name: 'test', extra: 'field' };
    const raw = await ataResolver(
      strictSchema,
      { removeAdditional: true },
      { raw: true },
    )(rawInput, undefined, { fields, shouldUseNativeValidation });
    expect(raw).toEqual({
      errors: {},
      values: { name: 'test', extra: 'field' },
    });
    expect(raw.values).not.toBe(rawInput);
    expect(rawInput).toEqual({ name: 'test', extra: 'field' });
  });

  it('should pass non-cloneable values through without mutating input', async () => {
    const defaultSchema = {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 3 },
        role: { type: 'string', default: 'user' },
      },
      required: ['name'],
    };
    const callback = () => 'ok';
    const token = Symbol('token');
    const weakMap = new WeakMap<object, string>();
    const promise = Promise.resolve('ok');
    const input: FieldValues = {
      name: 'abc',
      callback,
      token,
      weakMap,
      promise,
    };

    const valid = await ataResolver(defaultSchema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(valid.errors).toEqual({});
    expect(valid.values.name).toBe('abc');
    expect(valid.values.role).toBe('user');
    expect(valid.values.callback).toBe(callback);
    expect(valid.values.token).toBe(token);
    expect(valid.values.weakMap).toBe(weakMap);
    expect(valid.values.promise).toBe(promise);
    expect(hasOwn(input, 'role')).toBe(false);
    expect(input.callback).toBe(callback);

    const raw = await ataResolver(defaultSchema, undefined, { raw: true })(
      input,
      undefined,
      { fields, shouldUseNativeValidation },
    );
    expect(raw.errors).toEqual({});
    expect(raw.values).not.toBe(input);
    expect(raw.values.name).toBe('abc');
    expect(raw.values.callback).toBe(callback);
    expect(hasOwn(raw.values, 'role')).toBe(false);

    const invalidInput = { name: 'x', callback };
    const invalid = await ataResolver(defaultSchema)(invalidInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(invalid.errors.name?.type).toBe('minLength');
    expect(invalid.values).toEqual({});
    expect(invalidInput).toEqual({ name: 'x', callback });
  });

  it('should preserve references and prototypes when validation changes nothing', async () => {
    class User {
      name: string;

      constructor(name: string) {
        this.name = name;
      }

      greet() {
        return `hi ${this.name}`;
      }
    }

    const label = new User('abc');
    const nested = { count: 1 };
    const input = { name: 'abc', nested, label };
    const noChangeSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        nested: { type: 'object', properties: { count: { type: 'integer' } } },
        label: { type: 'object', properties: { name: { type: 'string' } } },
      },
      required: ['name'],
    };

    const result = await ataResolver(noChangeSchema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values).toBe(input);
    expect(result.values.nested).toBe(nested);
    expect(result.values.label).toBe(label);
    expect(result.values.label).toBeInstanceOf(User);
    expect(result.values.label.greet()).toBe('hi abc');
  });

  it('should preserve untouched references and prototypes when defaults apply', async () => {
    class User {
      name: string;

      constructor(name: string) {
        this.name = name;
      }

      greet() {
        return `hi ${this.name}`;
      }
    }

    const profile = { count: 1 };
    const label = new User('abc');
    const input: FieldValues = { name: 'abc', profile, label };
    const partialSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        role: { type: 'string', default: 'user' },
        profile: {
          type: 'object',
          properties: { count: { type: 'integer' } },
        },
        label: { type: 'object', properties: { name: { type: 'string' } } },
      },
      required: ['name'],
    };

    const result = await ataResolver(partialSchema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values.name).toBe('abc');
    expect(result.values.role).toBe('user');
    expect(result.values).not.toBe(input);
    expect(result.values.profile).toBe(profile);
    expect(result.values.label).toBe(label);
    expect(result.values.label).toBeInstanceOf(User);
    expect(hasOwn(input, 'role')).toBe(false);
  });

  it('should pass class instances through by reference', async () => {
    class User {
      name: string;

      constructor(name: string) {
        this.name = name;
      }

      greet() {
        return `hi ${this.name}`;
      }
    }

    class PrivateUser {
      #name: string;

      constructor(name: string) {
        this.#name = name;
      }

      get name() {
        return this.#name;
      }
    }

    class Vault {
      #role = 'none';
      name = 'abc';

      get role() {
        return this.#role;
      }

      set role(value: string) {
        this.#role = value;
      }
    }

    const user = new User('abc');
    const privateUser = new PrivateUser('abc');
    const vault = new Vault();
    const schema = {
      type: 'object',
      properties: {
        user: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            role: { type: 'string', default: 'member' },
          },
          required: ['name'],
        },
        privateUser: {
          type: 'object',
          properties: { name: { type: 'string', minLength: 3 } },
        },
        vault: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            role: { type: 'string', default: 'user' },
          },
          required: ['name'],
        },
      },
      required: ['user', 'privateUser', 'vault'],
    };

    const input: FieldValues = { user, privateUser, vault };
    const result = await ataResolver(schema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values.user).toBe(user);
    expect(result.values.user).toBeInstanceOf(User);
    expect(result.values.user.greet()).toBe('hi abc');
    expect(result.values.user.role).toBe('member');
    expect(hasOwn(user, 'role')).toBe(true);
    expect(result.values.privateUser).toBe(privateUser);
    expect(result.values.privateUser.name).toBe('abc');
    expect(result.values.vault).toBe(vault);
    expect(result.values.vault.role).toBe('user');
    expect(hasOwn(vault, 'role')).toBe(false);
  });

  it('should pass built-in and tagged values through by reference', async () => {
    class Tagged {
      name: string;

      constructor() {
        this.name = 'a';
      }

      get [Symbol.toStringTag]() {
        return 'Tagged';
      }

      greet() {
        return 'hi';
      }
    }

    const date = new Date('2020-01-01T00:00:00Z');
    const regexp = /abc/gi;
    const error = new Error('boom');
    const boxed = Object.assign(new String('abc'), { flag: true });
    const map = Object.assign(new Map<string, number>(), {
      name: 'a',
      extra: 1,
    });
    const set = Object.assign(new Set<string>(['a']), { age: '25' });
    const tagged = new Tagged();
    const schema = {
      type: 'object',
      properties: {
        date: {
          type: 'object',
          properties: { label: { type: 'string', default: 'd' } },
        },
        regexp: {
          type: 'object',
          properties: { tag: { type: 'string', default: 't' } },
        },
        error: {
          type: 'object',
          properties: { field: { type: 'string', default: 'f' } },
        },
        boxed: {
          type: 'object',
          properties: { label: { type: 'string', default: 'x' } },
        },
        map: {
          type: 'object',
          properties: { name: { type: 'string' } },
          additionalProperties: false,
        },
        set: {
          type: 'object',
          properties: { age: { type: 'integer' } },
        },
        tagged: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            role: { type: 'string', default: 'user' },
          },
        },
      },
      required: ['date', 'regexp', 'error', 'boxed', 'map', 'set', 'tagged'],
    };

    const input: FieldValues = { date, regexp, error, boxed, map, set, tagged };
    const result = await ataResolver(schema, {
      coerceTypes: true,
      removeAdditional: true,
    })(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values.date).toBe(date);
    expect(result.values.date).toBeInstanceOf(Date);
    expect(result.values.date.getTime()).toBe(date.getTime());
    expect(result.values.date.label).toBe('d');
    expect(hasOwn(date, 'label')).toBe(true);
    expect(result.values.regexp).toBe(regexp);
    expect(result.values.regexp).toBeInstanceOf(RegExp);
    expect(result.values.regexp.tag).toBe('t');
    expect(hasOwn(regexp, 'tag')).toBe(true);
    expect(result.values.error).toBe(error);
    expect(result.values.error).toBeInstanceOf(Error);
    expect(result.values.error.message).toBe('boom');
    expect(result.values.error.field).toBe('f');
    expect(hasOwn(error, 'field')).toBe(true);
    expect(result.values.boxed).toBe(boxed);
    expect(result.values.boxed).toBeInstanceOf(String);
    expect(result.values.boxed.flag).toBe(true);
    expect(result.values.boxed.label).toBe('x');
    expect(hasOwn(boxed, 'label')).toBe(true);
    expect(result.values.map).toBe(map);
    expect(result.values.map).toBeInstanceOf(Map);
    expect(result.values.map.name).toBe('a');
    expect(hasOwn(map, 'extra')).toBe(false);
    expect(result.values.set).toBe(set);
    expect(result.values.set).toBeInstanceOf(Set);
    expect(result.values.set.age).toBe(25);
    expect(set.age).toBe(25);
    expect(result.values.tagged).toBe(tagged);
    expect(result.values.tagged).toBeInstanceOf(Tagged);
    expect(result.values.tagged.greet()).toBe('hi');
    expect(result.values.tagged.role).toBe('user');
    expect(hasOwn(tagged, 'role')).toBe(true);
  });

  it('should keep exotic built-ins functional when passed through', async () => {
    const bytes = new Uint8Array([1, 2]);
    const url = new URL('https://example.com/a');
    const params = new URLSearchParams('a=1');
    const buffer = new ArrayBuffer(4);
    const view = new DataView(buffer);
    view.setInt8(0, 7);
    const domError = new DOMException('bad', 'Error');
    const weakMap = new WeakMap<object, number>();
    weakMap.set(bytes, 5);
    const promise = Promise.resolve('ok');
    const schema = {
      type: 'object',
      properties: {
        bytes: {
          type: 'object',
          properties: { label: { type: 'string', default: 'b' } },
        },
        url: {
          type: 'object',
          properties: { label: { type: 'string', default: 'u' } },
        },
        params: {
          type: 'object',
          properties: { label: { type: 'string', default: 'p' } },
        },
        buffer: {
          type: 'object',
          properties: { label: { type: 'string', default: 'a' } },
        },
        view: {
          type: 'object',
          properties: { label: { type: 'string', default: 'v' } },
        },
        domError: {
          type: 'object',
          properties: { label: { type: 'string', default: 'e' } },
        },
      },
      required: ['bytes', 'url', 'params', 'buffer', 'view', 'domError'],
    };

    const input: FieldValues = {
      bytes,
      url,
      params,
      buffer,
      view,
      domError,
      weakMap,
      promise,
    };
    const result = await ataResolver(schema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values.bytes).toBe(bytes);
    expect(result.values.bytes.length).toBe(2);
    expect(result.values.bytes.byteLength).toBe(2);
    expect(result.values.bytes[0]).toBe(1);
    expect(result.values.bytes.label).toBe('b');
    expect(result.values.url).toBe(url);
    expect(result.values.url.href).toBe('https://example.com/a');
    expect(result.values.url.label).toBe('u');
    expect(result.values.params).toBe(params);
    expect(result.values.params.size).toBe(1);
    expect(result.values.params.label).toBe('p');
    expect(result.values.buffer).toBe(buffer);
    expect(result.values.buffer.byteLength).toBe(4);
    expect(result.values.buffer.label).toBe('a');
    expect(result.values.view).toBe(view);
    expect(result.values.view.getInt8(0)).toBe(7);
    expect(result.values.view.label).toBe('v');
    expect(result.values.domError).toBe(domError);
    expect(result.values.domError.message).toBe('bad');
    expect(result.values.domError.label).toBe('e');
    expect(result.values.weakMap).toBe(weakMap);
    expect(result.values.promise).toBe(promise);
    expect(await result.values.promise).toBe('ok');
  });

  it('should validate class and built-in getters without reconstructing objects', async () => {
    class Hidden {
      v?: string;

      constructor(value: string) {
        Object.defineProperty(this, 'v', { value, enumerable: false });
      }

      get item() {
        return this.v?.length;
      }
    }

    const hidden = new Hidden('abc');
    const url = new URL('https://example.com/a');
    const bytes = new Uint8Array([1, 2]);
    const params = new URLSearchParams('a=1');
    const domError = new DOMException('bad', 'Error');
    const schema = {
      type: 'object',
      properties: {
        hidden: {
          type: 'object',
          properties: { item: { type: 'integer' } },
        },
        url: {
          type: 'object',
          properties: { href: { type: 'string', pattern: '^https://' } },
        },
        bytes: {
          type: 'object',
          properties: { length: { type: 'integer', minimum: 2 } },
        },
        params: {
          type: 'object',
          properties: { size: { type: 'integer', minimum: 1 } },
        },
        domError: {
          type: 'object',
          properties: { message: { type: 'string', minLength: 1 } },
        },
      },
      required: ['hidden', 'url', 'bytes', 'params', 'domError'],
    };

    const input: FieldValues = { hidden, url, bytes, params, domError };
    const result = await ataResolver(schema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values).toBe(input);
    expect(result.values.hidden).toBe(hidden);
    expect(result.values.url).toBe(url);
    expect(result.values.bytes).toBe(bytes);
    expect(result.values.params).toBe(params);
    expect(result.values.domError).toBe(domError);
  });

  it('should not trust Symbol.toStringTag when choosing the copy path', async () => {
    class TaggedMap {
      get [Symbol.toStringTag]() {
        return 'Map';
      }
    }

    class TaggedDate {
      get [Symbol.toStringTag]() {
        return 'Date';
      }
    }

    class TaggedSet {
      get [Symbol.toStringTag]() {
        return 'Set';
      }
    }

    class TaggedBlob {
      get [Symbol.toStringTag]() {
        return 'Blob';
      }
    }

    class TaggedArray extends Array<number | string> {
      get [Symbol.toStringTag]() {
        return 'MyArray';
      }
    }

    class TaggedError extends Error {
      get [Symbol.toStringTag]() {
        return 'MyError';
      }
    }

    class TaggedMapSubclass extends Map<string, number> {
      get [Symbol.toStringTag]() {
        return 'MyMap';
      }
    }

    const defaultSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        role: { type: 'string', default: 'user' },
      },
      required: ['name'],
    };
    const taggedMap = new TaggedMap();
    const taggedDate = new TaggedDate();
    const taggedSet = new TaggedSet();
    const taggedBlob = new TaggedBlob();
    const plainTagged = { [Symbol.toStringTag]: 'Map' };
    const hiddenTagged = Object.defineProperty({}, Symbol.toStringTag, {
      value: 'Date',
    });
    const arrayTagged = Object.assign([1, 2], { [Symbol.toStringTag]: 'Map' });
    const input: FieldValues = {
      name: 'abc',
      taggedMap,
      taggedDate,
      taggedSet,
      taggedBlob,
      plainTagged,
      hiddenTagged,
      arrayTagged,
    };

    const result = await ataResolver(defaultSchema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values.role).toBe('user');
    expect(result.values.taggedMap).toBe(taggedMap);
    expect(result.values.taggedDate).toBe(taggedDate);
    expect(result.values.taggedSet).toBe(taggedSet);
    expect(result.values.taggedBlob).toBe(taggedBlob);
    expect(result.values.plainTagged).toBe(plainTagged);
    expect(result.values.hiddenTagged).toBe(hiddenTagged);
    expect(result.values.arrayTagged).toBe(arrayTagged);
    expect(hasOwn(arrayTagged, Symbol.toStringTag)).toBe(true);
    expect(hasOwn(input, 'role')).toBe(false);

    const taggedObjectSchema = {
      type: 'object',
      properties: {
        value: {
          type: 'object',
          properties: { role: { type: 'string', default: 'user' } },
        },
      },
      required: ['value'],
    };
    const plainChangedInput: FieldValues = { value: plainTagged };
    const plainChanged = await ataResolver(taggedObjectSchema)(
      plainChangedInput,
      undefined,
      { fields, shouldUseNativeValidation },
    );
    expect(plainChanged.errors).toEqual({});
    expect(plainChanged.values.value).not.toBe(plainTagged);
    expect(plainChanged.values.value.role).toBe('user');
    expect(plainChanged.values.value[Symbol.toStringTag]).toBe('Map');

    const hiddenChangedInput: FieldValues = { value: hiddenTagged };
    const hiddenChanged = await ataResolver(taggedObjectSchema)(
      hiddenChangedInput,
      undefined,
      { fields, shouldUseNativeValidation },
    );
    expect(hiddenChanged.errors).toEqual({});
    expect(hiddenChanged.values.value).not.toBe(hiddenTagged);
    expect(hiddenChanged.values.value.role).toBe('user');

    const arraySchema = {
      type: 'object',
      properties: {
        x: { type: 'array', items: { type: 'integer' } },
      },
      required: ['x'],
    };
    const good = new TaggedArray();
    good.push(1, 2);
    const goodInput: FieldValues = { x: good };
    const goodResult = await ataResolver(arraySchema)(goodInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(goodResult.errors).toEqual({});
    expect(goodResult.values.x).toBe(good);
    expect(goodResult.values.x).toBeInstanceOf(TaggedArray);
    expect(Array.isArray(goodResult.values.x)).toBe(true);

    const coerced = new TaggedArray();
    coerced.push('1', 2);
    const coercedResult = await ataResolver(arraySchema, {
      coerceTypes: true,
    })({ x: coerced }, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(coercedResult.errors).toEqual({});
    expect(coercedResult.values.x).not.toBe(coerced);
    expect(coercedResult.values.x).toBeInstanceOf(TaggedArray);
    expect(Array.from(coercedResult.values.x as number[])).toEqual([1, 2]);
    expect(coerced[0]).toBe('1');

    const bad = new TaggedArray();
    bad.push('a', 2);
    const badInput: FieldValues = { x: bad };
    const badResult = await ataResolver(arraySchema)(badInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    const badErrors = badResult.errors.x as unknown as
      | { type?: string }[]
      | undefined;
    expect(badErrors?.[0]?.type).toBe('type');

    const objectSchema = {
      type: 'object',
      properties: { value: { type: 'object' } },
      required: ['value'],
    };
    const objectResult = await ataResolver(objectSchema)(
      { value: good },
      undefined,
      { fields, shouldUseNativeValidation },
    );
    expect(objectResult.errors.value?.type).toBe('type');

    const error = new TaggedError('boom');
    const map = new TaggedMapSubclass([['k', 1]]);
    const changedSchema = {
      type: 'object',
      properties: {
        error: {
          type: 'object',
          properties: { label: { type: 'string', default: 'x' } },
        },
        map: {
          type: 'object',
          properties: { label: { type: 'string', default: 'x' } },
        },
      },
      required: ['error', 'map'],
    };
    const changedInput: FieldValues = { error, map };
    const changed = await ataResolver(changedSchema)(changedInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(changed.errors).toEqual({});
    expect(changed.values.error).toBe(error);
    expect(changed.values.error.message).toBe('boom');
    expect(typeof changed.values.error.stack).toBe('string');
    expect(changed.values.error.label).toBe('x');
    expect(changed.values.map).toBe(map);
    expect(changed.values.map.size).toBe(1);
    expect(changed.values.map.get('k')).toBe(1);
    expect(changed.values.map.label).toBe('x');
  });

  it('should not read throwing enumerable getters outside the schema', async () => {
    const defaultSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        role: { type: 'string', default: 'user' },
      },
      required: ['name'],
    };
    const input: FieldValues = { name: 'abc' };
    Object.defineProperty(input, 'boom', {
      enumerable: true,
      get() {
        throw new Error('getter boom');
      },
    });

    const result = await ataResolver(defaultSchema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values.role).toBe('user');
    expect(hasOwn(input, 'role')).toBe(false);
    expect(() => result.values.boom).toThrow('getter boom');
  });

  it('should keep untouched built-in values by reference', async () => {
    const defaultSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        role: { type: 'string', default: 'user' },
      },
      required: ['name'],
    };
    const date = new Date('2020-01-01T00:00:00Z');
    const map = new Map([['k', 1]]);
    const set = new Set([1]);
    const regexp = /x/g;
    const callback = () => 'ok';
    const input: FieldValues = {
      name: 'abc',
      date,
      map,
      set,
      regexp,
      callback,
    };

    const result = await ataResolver(defaultSchema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values.role).toBe('user');
    expect(result.values.date).toBe(date);
    expect(result.values.map).toBe(map);
    expect(result.values.set).toBe(set);
    expect(result.values.regexp).toBe(regexp);
    expect(result.values.callback).toBe(callback);
    expect(hasOwn(input, 'role')).toBe(false);
  });

  it('should preserve array subclass prototypes and untouched items', async () => {
    class NamedArray extends Array<{ age: number | string }> {
      extra?: string;
    }

    const untouched = { age: 7 };
    const changed = { age: '25' };
    const items = new NamedArray();
    items.push(untouched, changed);
    items.extra = 'e';
    const arraySchema = {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: { age: { type: 'integer' } },
          },
        },
      },
      required: ['items'],
    };

    const result = await ataResolver(arraySchema, { coerceTypes: true })(
      { items },
      undefined,
      { fields, shouldUseNativeValidation },
    );

    expect(result.errors).toEqual({});
    expect(result.values.items).not.toBe(items);
    expect(result.values.items).toBeInstanceOf(NamedArray);
    expect(result.values.items.extra).toBe('e');
    expect(result.values.items[0]).toBe(untouched);
    expect(result.values.items[1].age).toBe(25);
    expect(untouched.age).toBe(7);
    expect(changed.age).toBe('25');
  });

  it('should handle frozen, cyclic, null-prototype and __proto__ inputs', async () => {
    const defaultSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        role: { type: 'string', default: 'user' },
        nested: { type: 'object', properties: { count: { type: 'integer' } } },
      },
      required: ['name'],
    };

    const nested = Object.freeze({ count: 1 });
    const frozenInput: FieldValues = Object.freeze({ name: 'abc', nested });
    const frozen = await ataResolver(defaultSchema)(frozenInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(frozen.errors.name).toBeUndefined();
    expect(frozen.values.role).toBe('user');
    expect(frozen.values.nested).toBe(nested);
    expect(hasOwn(nested, 'role')).toBe(false);

    const cyclicSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        role: { type: 'string', default: 'user' },
        self: { type: 'object' },
      },
      required: ['name'],
    };
    const cyclic: FieldValues = { name: 'abc' };
    cyclic.self = cyclic;
    const cyclicResult = await ataResolver(cyclicSchema)(cyclic, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(cyclicResult.errors.name).toBeUndefined();
    expect(cyclicResult.values.role).toBe('user');
    expect(cyclicResult.values.self).toBe(cyclicResult.values);
    expect(cyclic.role).toBeUndefined();
    expect(cyclic.self).toBe(cyclic);

    const unchanged: FieldValues = { name: 'abc' };
    unchanged.self = unchanged;
    const unchangedResult = await ataResolver(cyclicSchema, {
      useDefaults: false,
    })(unchanged, undefined, { fields, shouldUseNativeValidation });
    expect(unchangedResult.errors.name).toBeUndefined();
    expect(unchangedResult.values).toBe(unchanged);
    expect(unchangedResult.values.self).toBe(unchanged);

    const nullProto = Object.create(null) as FieldValues;
    nullProto.name = 'abc';
    const nestedNull = Object.create(null) as FieldValues;
    nestedNull.count = 1;
    nullProto.nested = nestedNull;
    const nullResult = await ataResolver(defaultSchema)(nullProto, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(nullResult.values.role).toBe('user');
    expect(Object.getPrototypeOf(nullResult.values)).toBeNull();
    expect(nullResult.values.nested).toBe(nestedNull);
    expect(hasOwn(nullProto, 'role')).toBe(false);

    const protoInput = JSON.parse('{"__proto__":{"polluted":1},"name":"abc"}');
    const protoResult = await ataResolver(defaultSchema)(
      protoInput,
      undefined,
      { fields, shouldUseNativeValidation },
    );
    expect(protoResult.values.role).toBe('user');
    expect(
      Object.getOwnPropertyDescriptor(protoResult.values, '__proto__')?.value,
    ).toEqual({ polluted: 1 });
    expect(Object.getPrototypeOf(protoResult.values)).toBe(Object.prototype);
    expect(({} as { polluted?: number }).polluted).toBeUndefined();
    expect(hasOwn(protoInput, 'role')).toBe(false);
  });

  it('should pass File and Blob values through by reference', async () => {
    const file = new File(['abc'], 'a.png', {
      type: 'image/png',
      lastModified: 5,
    });
    const blob = new Blob(['xyz'], { type: 'text/plain' });
    const fileSchema = {
      type: 'object',
      properties: {
        file: {
          type: 'object',
          properties: { label: { type: 'string', default: 'f' } },
        },
        blob: {
          type: 'object',
          properties: { label: { type: 'string', default: 'b' } },
        },
      },
      required: ['file', 'blob'],
    };

    const input: FieldValues = { file, blob };
    const result = await ataResolver(fileSchema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values.file).toBe(file);
    expect(result.values.file).toBeInstanceOf(File);
    expect(result.values.file.name).toBe('a.png');
    expect(result.values.file.size).toBe(3);
    expect(result.values.file.type).toBe('image/png');
    expect(result.values.file.lastModified).toBe(5);
    expect(result.values.file.label).toBe('f');
    expect(hasOwn(file, 'label')).toBe(true);
    expect(result.values.blob).toBe(blob);
    expect(result.values.blob).toBeInstanceOf(Blob);
    expect(result.values.blob.size).toBe(3);
    expect(result.values.blob.label).toBe('b');
    expect(hasOwn(blob, 'label')).toBe(true);
  });

  it('should keep form values pristine when trigger and submit run', async () => {
    const defaultSchema = {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 3 },
        role: { type: 'string', default: 'user' },
      },
      required: ['name'],
    };
    const form = createFormControl({
      resolver: ataResolver(defaultSchema),
      defaultValues: { name: 'x' },
    });
    form.subscribe({ formState: {}, callback: () => {} });
    form.register('name');

    expect(await form.trigger()).toBe(false);
    expect(form.getValues()).toEqual({ name: 'x' });

    form.setValue('name', 'abc');
    let submitted: unknown;
    await form.handleSubmit((data) => {
      submitted = data;
    })();
    expect(submitted).toEqual({ name: 'abc', role: 'user' });
    expect(form.getValues()).toEqual({ name: 'abc' });
  });
});
