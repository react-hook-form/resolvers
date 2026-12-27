import { renderHook } from '@testing-library/react';
import Schema, { number, string } from 'computed-types';
import { Resolver, SubmitHandler, useForm } from 'react-hook-form';
import { computedTypesResolver } from '..';
import { fields, invalidData, schema, validData } from './__fixtures__/data';

const shouldUseNativeValidation = false;

describe('computedTypesResolver', () => {
  it('should return values from computedTypesResolver when validation pass', async () => {
    const result = await computedTypesResolver(schema)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return a single error from computedTypesResolver when validation fails', async () => {
    const result = await computedTypesResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should throw any error unrelated to computed-types', async () => {
    const schemaWithCustomError = schema.transform(() => {
      throw Error('custom error');
    });

    const promise = computedTypesResolver(schemaWithCustomError)(
      validData,
      undefined,
      {
        fields,
        shouldUseNativeValidation,
      },
    );

    await expect(promise).rejects.toThrow('custom error');
  });

  it('should throw unrelated errors that are also named ValidationError', async () => {
    const unrelatedError = Object.assign(new Error('custom error'), {
      name: 'ValidationError',
    });
    const throwingSchema = Schema({ id: number }).transform(() => {
      throw unrelatedError;
    });

    const promise = computedTypesResolver(throwingSchema)(
      { id: 1 },
      undefined,
      { fields: {}, shouldUseNativeValidation },
    );

    await expect(promise).rejects.toBe(unrelatedError);
  });

  it('should return an error of the root schema on the empty path', async () => {
    const rootSchema = Schema({ password: string, confirm: string }).test(
      ({ password, confirm }) => password === confirm,
      'Passwords must match',
    );

    const result = await computedTypesResolver(rootSchema)(
      { password: 'a', confirm: 'b' },
      undefined,
      { fields: {}, shouldUseNativeValidation },
    );

    expect(result).toEqual({
      values: {},
      errors: {
        '': { type: 'ValidationError', message: 'Passwords must match' },
      },
    });
  });

  /**
   * Type inference tests
   */
  it('should correctly infer the output type from a computedTypes schema', () => {
    const resolver = computedTypesResolver(Schema({ id: number }));

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a computedTypes schema using a transform', () => {
    const resolver = computedTypesResolver(
      Schema({ id: number.transform((val) => String(val)) }),
    );

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: string }>
    >();
  });

  it('should correctly infer the output type from a computedTypes schema for the handleSubmit function in useForm', () => {
    const schema = Schema({ id: number });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: computedTypesResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: number;
      }>
    >();
  });

  it('should correctly infer the output type from a computedTypes schema with a transform for the handleSubmit function in useForm', () => {
    const schema = Schema({ id: number.transform((val) => String(val)) });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: computedTypesResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: string;
      }>
    >();
  });
});
