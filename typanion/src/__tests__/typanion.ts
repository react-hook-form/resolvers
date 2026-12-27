import { renderHook } from '@testing-library/react';
import { SubmitHandler } from 'react-hook-form';
import { useForm } from 'react-hook-form';
import { Resolver } from 'react-hook-form';
import * as t from 'typanion';
import { typanionResolver } from '..';
import { fields, invalidData, schema, validData } from './__fixtures__/data';

const tmpObj = {
  validate: schema,
};

const shouldUseNativeValidation = false;

describe('typanionResolver', () => {
  it('should return values from typanionResolver when validation pass', async () => {
    const schemaSpy = vi.spyOn(tmpObj, 'validate');

    const result = await typanionResolver(schemaSpy as any)(
      validData,
      undefined,
      {
        fields,
        shouldUseNativeValidation,
      },
    );

    expect(schemaSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return a single error from typanionResolver when validation fails', async () => {
    const result = await typanionResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return coerced values without mutating the input when coercions are enabled', async () => {
    const coercionSchema = t.isObject({
      age: t.isNumber(),
      like: t.isObject({ enabled: t.isBoolean() }),
    });
    const resolver = typanionResolver(coercionSchema, { coercions: [] });

    const input = { age: '42', like: { enabled: 'true' } } as any;
    const result = await resolver(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      errors: {},
      values: { age: 42, like: { enabled: true } },
    });
    expect(input).toEqual({ age: '42', like: { enabled: 'true' } });

    const nextResult = await resolver(
      { age: '7', like: { enabled: 'false' } } as any,
      undefined,
      {
        fields,
        shouldUseNativeValidation,
      },
    );

    expect(nextResult).toEqual({
      errors: {},
      values: { age: 7, like: { enabled: false } },
    });
  });

  it('should return a copy of the input when coercions are enabled and raw=true', async () => {
    const coercionSchema = t.isObject({
      age: t.isNumber(),
      like: t.isObject({ enabled: t.isBoolean() }),
    });
    const input = { age: '42', like: { enabled: 'true' } } as any;

    const result = await typanionResolver(
      coercionSchema,
      { coercions: [] },
      { raw: true },
    )(input, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      errors: {},
      values: { age: '42', like: { enabled: 'true' } },
    });
    expect(result.values).not.toBe(input);
    expect(input).toEqual({ age: '42', like: { enabled: 'true' } });
  });

  it('should report isOneOf errors on the field path', async () => {
    const contact = t.isOneOf([
      t.isObject({ email: t.isString() }),
      t.isObject({
        phones: t.isArray(t.isOneOf([t.isNumber(), t.isBoolean()])),
      }),
    ]);
    const input = { email: 1, phones: ['x'] } as any;
    const options = { fields: {}, shouldUseNativeValidation };

    const contactErrors = {
      email: { message: 'Expected a string (got 1)', ref: undefined },
      phones: [{ message: 'Expected a number (got "x")', ref: undefined }],
    };

    expect(
      await typanionResolver(
        t.isObject({
          id: t.isOneOf([t.isString(), t.isNumber()]),
          contact,
        }),
      )({ id: false, contact: input } as any, undefined, options),
    ).toEqual({
      errors: {
        id: { message: 'Expected a string (got false)', ref: undefined },
        contact: contactErrors,
      },
      values: {},
    });

    expect(
      await typanionResolver(contact as any)(input, undefined, options),
    ).toEqual({ errors: contactErrors, values: {} });
  });

  it('should keep the first error when several errors have the same path', async () => {
    const getErrors = async (schema: any, values: any) =>
      (
        await typanionResolver(schema)(values, undefined, {
          fields: {},
          shouldUseNativeValidation,
        })
      ).errors;

    // one error for each failed branch, in the order of the branches
    expect(
      await getErrors(
        t.isObject({
          id: t.isOneOf([t.isString(), t.isNumber()]),
          toString: t.isOneOf([t.isNumber(), t.isString()]),
        }),
        { id: false, toString: false },
      ),
    ).toEqual({
      id: { message: 'Expected a string (got false)', ref: undefined },
      toString: { message: 'Expected a number (got false)', ref: undefined },
    });
  });

  /**
   * Type inference tests
   */
  it('should correctly infer the output type from a typanion schema', () => {
    const resolver = typanionResolver(t.isObject({ id: t.isNumber() }));

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<ObjectType<{ id: number }>, unknown, ObjectType<{ id: number }>>
    >();
  });

  it('should correctly infer the output type from a typanion schema for the handleSubmit function in useForm', () => {
    const schema = t.isObject({ id: t.isNumber() });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: typanionResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number>();

    expectTypeOf(form.handleSubmit)
      .parameter(0)
      .toEqualTypeOf<SubmitHandler<ObjectType<{ id: number }>>>();
  });
});

/**
 * Copied from Typanion source code because it's not exported
 */

declare type ExtractIndex<T> = {
  // biome-ignore lint/complexity/noBannedTypes: for testing purposes
  [K in keyof T as {} extends Record<K, 1> ? K : never]: T[K];
};
declare type RemoveIndex<T> = {
  // biome-ignore lint/complexity/noBannedTypes: for testing purposes
  [K in keyof T as {} extends Record<K, 1> ? never : K]: T[K];
};
declare type UndefinedProperties<T> = {
  [P in keyof T]-?: undefined extends T[P] ? P : never;
}[keyof T];
declare type UndefinedToOptional<T> = Partial<Pick<T, UndefinedProperties<T>>> &
  Pick<T, Exclude<keyof T, UndefinedProperties<T>>>;
declare type ObjectType<T> = UndefinedToOptional<RemoveIndex<T>> &
  ExtractIndex<T>;
