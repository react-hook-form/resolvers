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

  it('should not mutate nested plain objects and arrays when defaults are applied', async () => {
    const nestedSchema = {
      type: 'object',
      properties: {
        profile: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            role: { type: 'string', default: 'user' },
          },
          required: ['name'],
        },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: { count: { type: 'integer', default: 0 } },
          },
        },
      },
      required: ['profile', 'items'],
    };
    const profile = { name: 'abc' };
    const item = { count: 1 };
    const input: FieldValues = { profile, items: [item] };

    const result = await ataResolver(nestedSchema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values).toEqual({
      profile: { name: 'abc', role: 'user' },
      items: [{ count: 1 }],
    });
    expect(result.values.profile).not.toBe(profile);
    expect(result.values.items).not.toBe(input.items);
    expect(result.values.items[0]).not.toBe(item);
    expect(hasOwn(profile, 'role')).toBe(false);
    expect(input).toEqual({ profile: { name: 'abc' }, items: [{ count: 1 }] });
  });

  it('should not mutate input when coerceTypes or removeAdditional are enabled', async () => {
    const coerceSchema = {
      type: 'object',
      properties: {
        age: { type: 'integer' },
        active: { type: 'boolean' },
        profile: {
          type: 'object',
          properties: { age: { type: 'integer' } },
          required: ['age'],
        },
      },
      required: ['age', 'active', 'profile'],
    };
    const coerceInput = {
      age: '25',
      active: 'true',
      profile: { age: '30' },
    };
    const coerced = await ataResolver(coerceSchema, { coerceTypes: true })(
      coerceInput,
      undefined,
      { fields, shouldUseNativeValidation },
    );
    expect(coerced).toEqual({
      errors: {},
      values: { age: 25, active: true, profile: { age: 30 } },
    });
    expect(coerceInput).toEqual({
      age: '25',
      active: 'true',
      profile: { age: '30' },
    });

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

  it('should pass non-cloneable values through without throwing', async () => {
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

  it('should pass class instances and built-ins through by reference', async () => {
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

    const user = new User('abc');
    const privateUser = new PrivateUser('abc');
    class TaggedArray extends Array<number> {}

    const taggedArray = new TaggedArray();
    taggedArray.push(1);
    const date = new Date('2020-01-01T00:00:00Z');
    const map = new Map([['k', 1]]);
    const callback = () => 'ok';
    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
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
      },
      required: ['name', 'user', 'privateUser'],
    };
    const input: FieldValues = {
      name: 'abc',
      user,
      privateUser,
      date,
      map,
      callback,
      taggedArray,
    };

    const result = await ataResolver(schema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values).not.toBe(input);
    expect(result.values.user).toBe(user);
    expect(result.values.user).toBeInstanceOf(User);
    expect(result.values.user.greet()).toBe('hi abc');
    expect(result.values.user.role).toBe('member');
    expect(hasOwn(user, 'role')).toBe(true);
    expect(result.values.privateUser).toBe(privateUser);
    expect(result.values.privateUser.name).toBe('abc');
    expect(result.values.date).toBe(date);
    expect(result.values.date.getTime()).toBe(date.getTime());
    expect(result.values.map).toBe(map);
    expect(result.values.map.get('k')).toBe(1);
    expect(result.values.callback).toBe(callback);
    expect(result.values.taggedArray).toBe(taggedArray);
    expect(result.values.taggedArray).toBeInstanceOf(TaggedArray);
    expect(hasOwn(input, 'role')).toBe(false);
  });

  it('should copy plain objects and arrays, including cyclic and null-prototype values', async () => {
    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        role: { type: 'string', default: 'user' },
        tags: { type: 'array', items: { type: 'string' } },
        nested: { type: 'object', properties: { count: { type: 'integer' } } },
        self: { type: 'object' },
      },
      required: ['name'],
    };

    const nested = { count: 1 };
    const tags = ['a'];
    const input: FieldValues = { name: 'abc', nested, tags };
    const result = await ataResolver(schema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(result.errors).toEqual({});
    expect(result.values).toEqual({
      name: 'abc',
      role: 'user',
      nested: { count: 1 },
      tags: ['a'],
    });
    expect(result.values).not.toBe(input);
    expect(result.values.nested).not.toBe(nested);
    expect(result.values.tags).not.toBe(tags);
    expect(input).toEqual({ name: 'abc', nested: { count: 1 }, tags: ['a'] });

    const shared = { count: 1 };
    const sharedResult = await ataResolver(
      {
        type: 'object',
        properties: { a: { type: 'object' }, b: { type: 'object' } },
      },
      { useDefaults: false },
    )({ a: shared, b: shared }, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(sharedResult.values.a).not.toBe(shared);
    expect(sharedResult.values.a).toBe(sharedResult.values.b);

    const cyclic: FieldValues = { name: 'abc' };
    cyclic.self = cyclic;
    const cyclicResult = await ataResolver(schema)(cyclic, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(cyclicResult.errors).toEqual({});
    expect(cyclicResult.values.role).toBe('user');
    expect(cyclicResult.values.self).toBe(cyclicResult.values);
    expect(cyclic.role).toBeUndefined();
    expect(cyclic.self).toBe(cyclic);

    const nullProto = Object.create(null) as FieldValues;
    nullProto.name = 'abc';
    const nullNested = Object.create(null) as FieldValues;
    nullNested.count = 1;
    nullProto.nested = nullNested;
    const nullResult = await ataResolver(schema)(nullProto, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(nullResult.values.role).toBe('user');
    expect(Object.getPrototypeOf(nullResult.values)).toBeNull();
    expect(nullResult.values.nested).not.toBe(nullNested);
    expect(nullResult.values.nested.count).toBe(1);
    expect(hasOwn(nullProto, 'role')).toBe(false);

    const protoInput = JSON.parse('{"__proto__":{"polluted":1},"name":"abc"}');
    const protoResult = await ataResolver(schema)(protoInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(protoResult.values.role).toBe('user');
    expect(
      Object.getOwnPropertyDescriptor(protoResult.values, '__proto__')?.value,
    ).toEqual({ polluted: 1 });
    expect(Object.getPrototypeOf(protoResult.values)).toBe(Object.prototype);
    expect(({} as { polluted?: number }).polluted).toBeUndefined();
    expect(hasOwn(protoInput, 'role')).toBe(false);

    const frozenInput = Object.freeze({ name: 'abc' }) as FieldValues;
    const frozenResult = await ataResolver(schema)(frozenInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(frozenResult.errors).toEqual({});
    expect(frozenResult.values.role).toBe('user');
    expect(hasOwn(frozenInput, 'role')).toBe(false);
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
