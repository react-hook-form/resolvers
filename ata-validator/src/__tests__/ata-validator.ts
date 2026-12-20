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

  it('should keep custom prototype when validation changes a class instance', async () => {
    class User {
      name: string;

      constructor(name: string) {
        this.name = name;
      }

      greet() {
        return `hi ${this.name}`;
      }
    }

    const user = new User('abc');
    const userSchema = {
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
      },
      required: ['user'],
    };

    const input: FieldValues = { user };
    const result = await ataResolver(userSchema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors.user).toBeUndefined();
    expect(result.values.user).not.toBe(user);
    expect(result.values.user).toBeInstanceOf(User);
    expect(result.values.user.greet()).toBe('hi abc');
    expect(result.values.user.role).toBe('member');
    expect(hasOwn(user, 'role')).toBe(false);
  });

  it('should isolate built-in values from nested preprocessing', async () => {
    const date = new Date('2020-01-01T00:00:00Z');
    const regexp = /abc/gi;
    const error = new Error('boom');
    const boxed = Object.assign(new String('abc'), { flag: true });
    const builtinSchema = {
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
      },
      required: ['date', 'regexp', 'error', 'boxed'],
    };

    const input: FieldValues = { date, regexp, error, boxed };
    const result = await ataResolver(builtinSchema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(hasOwn(date, 'label')).toBe(false);
    expect(result.values.date).toBeInstanceOf(Date);
    expect(result.values.date.getTime()).toBe(date.getTime());
    expect(result.values.date.label).toBe('d');
    expect(hasOwn(regexp, 'tag')).toBe(false);
    expect(result.values.regexp).toBeInstanceOf(RegExp);
    expect(result.values.regexp.tag).toBe('t');
    expect(hasOwn(error, 'field')).toBe(false);
    expect(result.values.error).toBeInstanceOf(Error);
    expect(result.values.error.message).toBe('boom');
    expect(result.values.error.field).toBe('f');
    expect(hasOwn(boxed, 'label')).toBe(false);
    expect(result.values.boxed).toBeInstanceOf(String);
    expect(result.values.boxed.flag).toBe(true);
    expect(result.values.boxed.label).toBe('x');
  });

  it('should isolate Map, Set and tagged class instances from nested preprocessing', async () => {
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

    const map = Object.assign(new Map<string, number>(), {
      name: 'a',
      extra: 1,
    });
    const set = Object.assign(new Set<string>(['a']), { age: '25' });
    const tagged = new Tagged();
    const collectionSchema = {
      type: 'object',
      properties: {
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
      required: ['map', 'set', 'tagged'],
    };

    const input: FieldValues = { map, set, tagged };
    const result = await ataResolver(collectionSchema, {
      coerceTypes: true,
      removeAdditional: true,
    })(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(map.extra).toBe(1);
    expect(result.values.map.extra).toBeUndefined();
    expect(result.values.map.name).toBe('a');
    expect(result.values.map).toBeInstanceOf(Map);
    expect(set.age).toBe('25');
    expect(result.values.set.age).toBe(25);
    expect(result.values.set).toBeInstanceOf(Set);
    expect(hasOwn(tagged, 'role')).toBe(false);
    expect(result.values.tagged).toBeInstanceOf(Tagged);
    expect(result.values.tagged.greet()).toBe('hi');
    expect(result.values.tagged.role).toBe('user');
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

  it('should isolate File and Blob values from nested preprocessing', async () => {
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
    expect(hasOwn(file, 'label')).toBe(false);
    expect(result.values.file).toBeInstanceOf(File);
    expect(result.values.file.name).toBe('a.png');
    expect(result.values.file.size).toBe(3);
    expect(result.values.file.type).toBe('image/png');
    expect(result.values.file.lastModified).toBe(5);
    expect(result.values.file.label).toBe('f');
    expect(hasOwn(blob, 'label')).toBe(false);
    expect(result.values.blob).toBeInstanceOf(Blob);
    expect(result.values.blob.size).toBe(3);
    expect(result.values.blob.label).toBe('b');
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
