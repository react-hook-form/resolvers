import * as Joi from 'joi';
import { joiResolver } from '..';
import { fields, invalidData, schema, validData } from './__fixtures__/data';

const shouldUseNativeValidation = false;

describe('joiResolver', () => {
  it('should return values from joiResolver when validation pass', async () => {
    const validateAsyncSpy = vi.spyOn(schema, 'validateAsync');
    const validateSpy = vi.spyOn(schema, 'validate');

    const result = await joiResolver(schema)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(validateSpy).not.toHaveBeenCalled();
    expect(validateAsyncSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ errors: {}, values: validData });
  });

  it.each([{}, { warnings: true }, { artifacts: true }, { debug: true }])(
    'returns the validated form fields with Joi options %j',
    async (options) => {
      const formSchema = Joi.object({
        value: Joi.number().min(10).warn(),
        warning: Joi.string(),
      });

      const result = await joiResolver(formSchema, options)(
        { value: '8', warning: 'Fragile' },
        undefined,
        { fields: {}, shouldUseNativeValidation },
      );

      expect(result).toEqual({
        values: { value: 8, warning: 'Fragile' },
        errors: {},
      });
    },
  );

  it('should return values from joiResolver with `mode: sync` when validation pass', async () => {
    const validateAsyncSpy = vi.spyOn(schema, 'validateAsync');
    const validateSpy = vi.spyOn(schema, 'validate');

    const result = await joiResolver(schema, undefined, {
      mode: 'sync',
    })(validData, undefined, { fields, shouldUseNativeValidation });

    expect(validateAsyncSpy).not.toHaveBeenCalled();
    expect(validateSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return a single error from joiResolver when validation fails', async () => {
    const result = await joiResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return a single error from joiResolver with `mode: sync` when validation fails', async () => {
    const validateAsyncSpy = vi.spyOn(schema, 'validateAsync');
    const validateSpy = vi.spyOn(schema, 'validate');

    const result = await joiResolver(schema, undefined, {
      mode: 'sync',
    })(invalidData, undefined, { fields, shouldUseNativeValidation });

    expect(validateAsyncSpy).not.toHaveBeenCalled();
    expect(validateSpy).toHaveBeenCalledTimes(1);
    expect(result).toMatchSnapshot();
  });

  it('should return all the errors from joiResolver when validation fails with `validateAllFieldCriteria` set to true', async () => {
    const result = await joiResolver(schema)(invalidData, undefined, {
      fields,
      criteriaMode: 'all',
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return all the errors from joiResolver when validation fails with `validateAllFieldCriteria` set to true and `mode: sync`', async () => {
    const result = await joiResolver(schema, undefined, { mode: 'sync' })(
      invalidData,
      undefined,
      {
        fields,
        criteriaMode: 'all',
        shouldUseNativeValidation,
      },
    );

    expect(result).toMatchSnapshot();
  });

  it('should return values from joiResolver when validation pass and pass down the Joi context', async () => {
    const context = { value: 'context' };
    const validateAsyncSpy = vi.spyOn(schema, 'validateAsync');
    const validateSpy = vi.spyOn(schema, 'validate');

    const result = await joiResolver(schema)(validData, context, {
      fields,
      shouldUseNativeValidation,
    });

    expect(validateSpy).not.toHaveBeenCalled();
    expect(validateAsyncSpy).toHaveBeenCalledTimes(1);
    expect(validateAsyncSpy).toHaveBeenCalledWith(validData, {
      abortEarly: false,
      context,
    });
    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('keeps the schemaOptions context when no form context is given', async () => {
    const contextSchema = Joi.object({
      value: Joi.string().valid(Joi.ref('$expected')),
    });

    const result = await joiResolver(contextSchema, {
      context: { expected: 'from-options' },
    })({ value: 'from-options' }, undefined, {
      fields: {},
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      errors: {},
      values: { value: 'from-options' },
    });
  });

  it('prefers the form context over the schemaOptions context', async () => {
    const contextSchema = Joi.object({
      value: Joi.string().valid(Joi.ref('$expected')),
    });

    const result = await joiResolver(contextSchema, {
      context: { expected: 'from-options' },
    })(
      { value: 'from-form' },
      { expected: 'from-form' },
      {
        fields: {},
        shouldUseNativeValidation,
      },
    );

    expect(result).toEqual({
      errors: {},
      values: { value: 'from-form' },
    });
  });

  it.each(['async', 'sync'] as const)(
    "should merge default joi resolver options with joi's options with `mode: %s`",
    async (mode) => {
      const formSchema = Joi.object({
        username: Joi.string().required(),
        password: Joi.string().required(),
      });
      const getErrorPaths = async (schemaOptions: Joi.ValidationOptions) => {
        const { errors } = await joiResolver(formSchema, schemaOptions, {
          mode,
        })({ extra: true }, undefined, {
          fields: {},
          shouldUseNativeValidation,
        });
        return Object.keys(errors);
      };

      expect(await getErrorPaths({ allowUnknown: true })).toEqual([
        'username',
        'password',
      ]);
      expect(
        await getErrorPaths({ allowUnknown: true, abortEarly: true }),
      ).toEqual(['username']);
    },
  );

  it('should throw any error unrelated to Joi', async () => {
    const schemaWithExternal = Joi.object({
      username: Joi.string().external(async () => {
        throw new Error('custom error');
      }),
    });
    const promise = joiResolver(schemaWithExternal)(
      { username: 'test' },
      undefined,
      { fields: {}, shouldUseNativeValidation },
    );

    await expect(promise).rejects.toThrow('custom error');
  });

  it('should return the errors reported by `external`', async () => {
    const schemaWithExternal = Joi.object({
      username: Joi.string().external((_, helpers) =>
        helpers.error('any.invalid'),
      ),
    });
    const result = await joiResolver(schemaWithExternal)(
      { username: 'test' },
      undefined,
      { fields: {}, shouldUseNativeValidation },
    );

    expect(result.errors).toMatchObject({ username: { type: 'any.invalid' } });
  });
});
