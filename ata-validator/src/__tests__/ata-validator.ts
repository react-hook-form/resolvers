import { ataResolver } from '..';
import {
  fields,
  invalidData,
  invalidDataWithUndefined,
  schema,
  validData,
} from './__fixtures__/data';

const shouldUseNativeValidation = false;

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
    const input = { age: '25', active: 'true' };

    const result = await ataResolver(coerceSchema, { coerceTypes: true })(
      input,
      undefined,
      { fields, shouldUseNativeValidation },
    );

    expect(result).toEqual({
      errors: {},
      values: { age: 25, active: true },
    });
    expect(input).toEqual({ age: '25', active: 'true' });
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
    const input = { name: 'test', extra: 'field' };

    const result = await ataResolver(strictSchema, {
      removeAdditional: true,
    })(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      errors: {},
      values: { name: 'test' },
    });
    expect(input).toEqual({ name: 'test', extra: 'field' });
  });

  it('should not mutate the input values object when validation applies defaults', async () => {
    const defaultSchema = {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 3 },
        role: { type: 'string', default: 'user' },
      },
      required: ['name'],
    };

    const validInput = { name: 'abc' };
    const validResult = await ataResolver(defaultSchema)(
      validInput,
      undefined,
      {
        fields,
        shouldUseNativeValidation,
      },
    );

    expect(validResult).toEqual({
      errors: {},
      values: { name: 'abc', role: 'user' },
    });
    expect(validInput).toEqual({ name: 'abc' });

    const invalidInput = { name: 'x' };
    const invalidResult = await ataResolver(defaultSchema)(
      invalidInput,
      undefined,
      {
        fields,
        shouldUseNativeValidation,
      },
    );

    expect(invalidResult.errors.name?.type).toBe('minLength');
    expect(invalidInput).toEqual({ name: 'x' });

    const noDefaultsInput = { name: 'abc' };
    const noDefaultsResult = await ataResolver(defaultSchema, {
      useDefaults: false,
    })(noDefaultsInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(noDefaultsResult).toEqual({
      errors: {},
      values: { name: 'abc' },
    });
    expect(noDefaultsInput).toEqual({ name: 'abc' });
  });

  it('should return a copy of the input values when raw=true and defaults are applied', async () => {
    const defaultSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        role: { type: 'string', default: 'user' },
      },
      required: ['name'],
    };
    const input = { name: 'abc' };

    const result = await ataResolver(defaultSchema, undefined, { raw: true })(
      input,
      undefined,
      { fields, shouldUseNativeValidation },
    );

    expect(result).toEqual({
      errors: {},
      values: { name: 'abc' },
    });
    expect(result.values).not.toBe(input);
    expect(input).toEqual({ name: 'abc' });
  });

  it('should accept non-cloneable form values outside the schema', async () => {
    const callback = () => 'ok';
    const token = Symbol('token');
    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 3 },
        role: { type: 'string', default: 'user' },
      },
      required: ['name'],
    };
    const input = { name: 'abc', callback, token };

    const result = await ataResolver(schema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      errors: {},
      values: { name: 'abc', role: 'user', callback, token },
    });
    expect(result.values.callback).toBe(callback);
    expect(result.values.token).toBe(token);
    expect(input).toEqual({ name: 'abc', callback, token });

    const rawResult = await ataResolver(schema, undefined, { raw: true })(
      input,
      undefined,
      { fields, shouldUseNativeValidation },
    );

    expect(rawResult).toEqual({
      errors: {},
      values: { name: 'abc', callback, token },
    });
    expect(rawResult.values).not.toBe(input);
    expect(rawResult.values.callback).toBe(callback);

    const invalidInput = { name: 'x', callback };
    const invalidResult = await ataResolver(schema)(invalidInput, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(invalidResult.errors.name?.type).toBe('minLength');
    expect(invalidInput).toEqual({ name: 'x', callback });
  });

  it('should preserve identity and custom prototypes when validation changes nothing', async () => {
    class Label {
      text: string;

      constructor(text: string) {
        this.text = text;
      }

      format() {
        return `label:${this.text}`;
      }
    }

    const label = new Label('abc');
    const nested = { count: 1 };
    const input = { name: 'abc', nested, label };
    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        nested: { type: 'object', properties: { count: { type: 'integer' } } },
        label: { type: 'object', properties: { text: { type: 'string' } } },
      },
      required: ['name'],
    };

    const result = await ataResolver(schema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values).toBe(input);
    expect(result.values.nested).toBe(nested);
    expect(result.values.label).toBe(label);
    expect(result.values.label).toBeInstanceOf(Label);
    expect(result.values.label.format()).toBe('label:abc');
  });

  it('should keep untouched nested references when validation applies defaults', async () => {
    const profile = { count: 1 };
    const input = { name: 'abc', profile };
    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        role: { type: 'string', default: 'user' },
        profile: {
          type: 'object',
          properties: { count: { type: 'integer' } },
        },
      },
      required: ['name'],
    };

    const result = await ataResolver(schema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      errors: {},
      values: { name: 'abc', role: 'user', profile: { count: 1 } },
    });
    expect(result.values).not.toBe(input);
    expect(result.values.profile).toBe(profile);
    expect(input).toEqual({ name: 'abc', profile });
  });

  it('should preserve custom prototypes when validation changes a class instance', async () => {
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
    const input = { user };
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
      },
      required: ['user'],
    };

    const result = await ataResolver(schema)(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({});
    expect(result.values.user).toBeInstanceOf(User);
    expect(result.values.user.greet()).toBe('hi abc');
    expect(result.values.user).toEqual(
      expect.objectContaining({ name: 'abc', role: 'member' }),
    );
    expect(user).not.toHaveProperty('role');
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
});
