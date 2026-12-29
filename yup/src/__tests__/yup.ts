import { renderHook } from '@testing-library/react';
import { type Resolver, type SubmitHandler, useForm } from 'react-hook-form';
/* eslint-disable no-console, @typescript-eslint/ban-ts-comment */
import * as yup from 'yup';
import { yupResolver } from '..';
import {
  fields,
  invalidData,
  schema,
  schemaWithWhen,
  validData,
} from './__fixtures__/data';

const shouldUseNativeValidation = false;

describe('yupResolver', () => {
  it('should return values from yupResolver when validation pass', async () => {
    const schemaSpy = vi.spyOn(schema, 'validate');
    const schemaSyncSpy = vi.spyOn(schema, 'validateSync');

    const result = await yupResolver(schema)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(schemaSpy).toHaveBeenCalledTimes(1);
    expect(schemaSyncSpy).not.toHaveBeenCalled();
    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return values from yupResolver with `mode: sync` when validation pass', async () => {
    const validateSyncSpy = vi.spyOn(schema, 'validateSync');
    const validateSpy = vi.spyOn(schema, 'validate');

    const result = await yupResolver(schema, undefined, {
      mode: 'sync',
    })(validData, undefined, { fields, shouldUseNativeValidation });

    expect(validateSyncSpy).toHaveBeenCalledTimes(1);
    expect(validateSpy).not.toHaveBeenCalled();
    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return a single error from yupResolver when validation fails', async () => {
    const result = await yupResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return a single error from yupResolver with `mode: sync` when validation fails', async () => {
    const validateSyncSpy = vi.spyOn(schema, 'validateSync');
    const validateSpy = vi.spyOn(schema, 'validate');

    const result = await yupResolver(schema, undefined, {
      mode: 'sync',
    })(invalidData, undefined, { fields, shouldUseNativeValidation });

    expect(validateSyncSpy).toHaveBeenCalledTimes(1);
    expect(validateSpy).not.toHaveBeenCalled();
    expect(result).toMatchSnapshot();
  });

  it('should return all the errors from yupResolver when validation fails with `validateAllFieldCriteria` set to true', async () => {
    const result = await yupResolver(schema)(invalidData, undefined, {
      fields,
      criteriaMode: 'all',
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return all the errors from yupResolver when validation fails with `validateAllFieldCriteria` set to true and `mode: sync`', async () => {
    const result = await yupResolver(schema, undefined, { mode: 'sync' })(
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

  it('should return an error from yupResolver when validation fails and pass down the yup context', async () => {
    const data = { name: 'eric' };
    const context = { min: true };
    const schemaWithContext = yup.object({
      name: yup
        .string()
        .required()
        .when('$min', ([min], schema) => {
          return min ? schema.min(6) : schema;
        }),
    });

    const validateSpy = vi.spyOn(schemaWithContext, 'validate');

    const result = await yupResolver(schemaWithContext)(data, context, {
      fields,
      shouldUseNativeValidation,
    });
    expect(validateSpy).toHaveBeenCalledTimes(1);
    expect(validateSpy).toHaveBeenCalledWith(
      data,
      expect.objectContaining({
        abortEarly: false,
        context,
      }),
    );
    expect(result).toMatchSnapshot();
  });

  it('should return correct error message with using yup.test', async () => {
    const result = await yupResolver(
      yup
        .object({
          name: yup.string(),
          email: yup.string(),
        })
        .test(
          'name',
          'Email or name are required',
          (value) => !!(value && (value.name || value.email)),
        ),
    )({ name: '', email: '' }, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it.each(['async', 'sync'] as const)(
    'should report pathless custom validation errors on the empty path in %s mode',
    async (mode) => {
      const schema = yup
        .object({
          name: yup.string().required('name is required'),
        })
        .test(
          'global',
          'invalid form',
          (value) =>
            new yup.ValidationError('invalid form', value, undefined, 'global'),
        );

      const result = await yupResolver(schema, undefined, { mode })(
        { name: '' },
        undefined,
        { fields: {}, shouldUseNativeValidation },
      );

      expect(result).toEqual({
        values: {},
        errors: {
          name: {
            type: 'required',
            message: 'name is required',
            ref: undefined,
          },
          '': {
            type: 'global',
            message: 'invalid form',
            ref: undefined,
          },
        },
      });
    },
  );

  it('should keep pathless errors separate from a field literally named undefined', async () => {
    const schema = yup
      .object({
        undefined: yup.string().required('field is required'),
      })
      .test(
        'global',
        'invalid form',
        (value) =>
          new yup.ValidationError('invalid form', value, undefined, 'global'),
      )
      .test(
        'another',
        'another error',
        (value) =>
          new yup.ValidationError('another error', value, undefined, 'another'),
      );

    const result = await yupResolver(schema)({ undefined: '' }, undefined, {
      fields: {},
      criteriaMode: 'all',
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      values: {},
      errors: {
        undefined: {
          type: 'required',
          message: 'field is required',
          types: { required: 'field is required' },
          ref: undefined,
        },
        '': {
          type: 'global',
          message: 'invalid form',
          types: { global: 'invalid form', another: 'another error' },
          ref: undefined,
        },
      },
    });
  });

  it('should keep nested field errors when a yup.test on their object fails', async () => {
    const result = await yupResolver(
      yup.object({
        user: yup
          .object({
            name: yup.string().required('name is required'),
            email: yup.string(),
          })
          .test('user', 'user is invalid', () => false),
      }),
    )({ user: { name: '', email: '' } }, undefined, {
      fields: {},
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      values: {},
      errors: {
        user: {
          type: 'user',
          message: 'user is invalid',
          ref: undefined,
          name: {
            type: 'required',
            message: 'name is required',
            ref: undefined,
          },
        },
      },
    });
  });

  it.each(['contacts.1.email', 'contacts[1].email', 'contacts[1]["email"]'])(
    'collects both errors when a custom test reports %s (#960)',
    async (path) => {
      const schema = yup.object({
        contacts: yup
          .array()
          .of(yup.object({ email: yup.string().email('Bad email') }))
          .test(
            'unique',
            'Duplicate',
            (rows, ctx) =>
              rows?.[0]?.email !== rows?.[1]?.email ||
              ctx.createError({ path }),
          ),
      });

      const { errors } = await yupResolver(schema)(
        { contacts: [{ email: 'bad' }, { email: 'bad' }] },
        undefined,
        {
          fields: {},
          names: ['contacts.0.email', 'contacts.1.email'],
          criteriaMode: 'all',
          shouldUseNativeValidation,
        },
      );

      expect(errors.contacts?.[1]?.email).toEqual({
        type: 'email',
        message: 'Bad email',
        types: { email: 'Bad email', unique: 'Duplicate' },
      });
    },
  );

  it('keeps the first error when a dot path precedes a bracket path', async () => {
    const schema = yup
      .object()
      .test('first', 'First', (_, ctx) =>
        ctx.createError({ path: 'contacts.0.email' }),
      )
      .test('second', 'Second', (_, ctx) =>
        ctx.createError({ path: 'contacts[0].email' }),
      );

    const { errors } = await yupResolver(schema)({}, undefined, {
      fields: {},
      criteriaMode: 'firstError',
      shouldUseNativeValidation,
    });

    expect(errors).toEqual({
      contacts: [{ email: { type: 'first', message: 'First' } }],
    });
  });

  it('keeps the child error when the parent uses a quoted key', async () => {
    const schema = yup
      .object({
        a: yup.object({
          b: yup.object({ c: yup.string().required('Required') }),
        }),
      })
      .test('parent', 'Invalid group', (_, ctx) =>
        ctx.createError({ path: 'a["b"]' }),
      );

    const { errors } = await yupResolver(schema)(
      { a: { b: { c: '' } } },
      undefined,
      {
        fields: {},
        names: ['a.b.c'],
        shouldUseNativeValidation,
      },
    );

    expect(errors.a?.b?.message).toBe('Invalid group');
    expect(errors.a?.b?.c?.message).toBe('Required');
  });

  it.each([
    ['groups[0].contacts.1.email', 'groups.0.contacts.1.email'],
    ["groups[0]['contacts'].1.email", 'groups.0.contacts.1.email'],
    ['contacts["x[1].email"]', 'contacts["x[1].email"]'],
    ['contacts[home].email', 'contacts[home].email'],
    ['contacts.x[1]y', 'contacts.x[1]y'],
  ])('sets the native message for %s', async (path, name) => {
    const ref = document.createElement('input');
    const schema = yup
      .object({ groups: yup.array(), contacts: yup.array() })
      .test('custom', 'Invalid', (_, ctx) => ctx.createError({ path }));

    await yupResolver(schema)({}, undefined, {
      fields: { [name]: { name, ref } },
      names: [name],
      shouldUseNativeValidation: true,
    });

    expect(ref.validationMessage).toBe('Invalid');
  });

  it("should merge default yup resolver options with yup's options", async () => {
    const validateSpy = vi.spyOn(schema, 'validate');

    await yupResolver(schema, { stripUnknown: true })(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(validateSpy.mock.calls[0][1]).toEqual(
      expect.objectContaining({ stripUnknown: true, abortEarly: false }),
    );
  });

  it('should report the error when abortEarly is true', async () => {
    const result = await yupResolver(schema, { abortEarly: true })(
      invalidData,
      undefined,
      { fields, shouldUseNativeValidation },
    );

    expect(result.values).toEqual({});
    expect(Object.keys(result.errors)).toHaveLength(1);
  });

  it('should throw an error without inner property', async () => {
    const result = await yupResolver(schemaWithWhen)(
      { name: 'test', value: '' },
      undefined,
      {
        fields,
        shouldUseNativeValidation,
      },
    );

    expect(result).toMatchSnapshot();
  });

  it('should throw any error unrelated to Yup', async () => {
    const schemaWithCustomError = schema.transform(() => {
      throw Error('custom error');
    });
    const promise = yupResolver(schemaWithCustomError)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    await expect(promise).rejects.toThrow('custom error');
  });

  it('should return values from yupResolver when validation pass & raw=true', async () => {
    const schemaSpy = vi.spyOn(schema, 'validate');
    const schemaSyncSpy = vi.spyOn(schema, 'validateSync');

    const result = await yupResolver(schema, undefined, { raw: true })(
      validData,
      undefined,
      {
        fields,
        shouldUseNativeValidation,
      },
    );

    expect(schemaSpy).toHaveBeenCalledTimes(1);
    expect(schemaSyncSpy).not.toHaveBeenCalled();
    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('shoud validate a lazy schema with success', async () => {
    const lazySchema = yup.lazy(() =>
      yup.object().shape({ firstName: yup.string().optional() }),
    );

    const schemaSpy = vi.spyOn(lazySchema, 'validate');
    const schemaSyncSpy = vi.spyOn(lazySchema, 'validateSync');

    const result = await yupResolver(lazySchema, undefined)(
      { firstName: 'resolver' },
      undefined,
      {
        fields: {
          firstName: {
            ref: { name: 'firstName' },
            name: 'firstName',
          },
        },
        shouldUseNativeValidation,
      },
    );

    expect(schemaSpy).toHaveBeenCalledTimes(1);
    expect(schemaSyncSpy).not.toHaveBeenCalled();
    expect(result).toEqual({ errors: {}, values: { firstName: 'resolver' } });
  });

  /**
   * Type inference tests
   */
  it('should correctly infer the output type from a yup schema', () => {
    const resolver = yupResolver(yup.object({ id: yup.number().required() }));

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a yup schema using a transform', () => {
    const resolver = yupResolver(
      yup.object({
        id: yup
          .number()
          .required()
          .transform((val) => String(val)),
      }),
    );

    // Because Yup is not able to infer the output type from the schema with a transform, the output type remains unchanged
    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a yup schema for the handleSubmit function in useForm', () => {
    const schema = yup.object({ id: yup.number().required() });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: yupResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: number;
      }>
    >();
  });

  it('should correctly infer the output type from a yup schema with a transform for the handleSubmit function in useForm', () => {
    const schema = yup.object({
      id: yup
        .number()
        .required()
        .transform((val) => String(val)),
    });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: yupResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number>();

    // Because Yup is not able to infer the output type from the schema with a transform, the output type remains unchanged
    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: number;
      }>
    >();
  });
});
