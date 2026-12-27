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

  it('should report errors of field names that typanion quotes', async () => {
    const quotedSchema = t.isObject({
      'first-name': t.isString(),
      'line-items': t.cascade(
        t.isArray(t.isObject({ 'unit-price': t.isNumber() })),
        [t.hasMinLength(2)],
      ),
    });
    const names = ['first-name', 'line-items.0.unit-price'] as const;
    const [firstName, unitPrice] = names.map(() =>
      document.createElement('input'),
    );

    const result = await typanionResolver(quotedSchema)(
      { 'line-items': [{ 'unit-price': 'a' }] } as any,
      undefined,
      {
        fields: {
          'first-name': { name: names[0], ref: firstName },
          'line-items': [
            { 'unit-price': { name: names[1], ref: unitPrice } },
          ] as any,
        },
        names: [...names],
        shouldUseNativeValidation: true,
      },
    );

    expect(result.errors).toEqual({
      'first-name': {
        message: 'Expected a string (got undefined)',
        ref: firstName,
      },
      'line-items': [
        {
          'unit-price': {
            message: 'Expected a number (got "a")',
            ref: unitPrice,
          },
        },
      ],
    });
    expect(firstName.validationMessage).toBe(
      'Expected a string (got undefined)',
    );
    expect(unitPrice.validationMessage).toBe('Expected a number (got "a")');
  });

  it('should set the root error of a field array whose name typanion quotes', async () => {
    const result = await typanionResolver(
      t.isObject({
        'line-items': t.cascade(t.isArray(t.isUnknown()), [t.hasMinLength(2)]),
      }),
    )({ 'line-items': [{}] }, undefined, {
      fields: {},
      names: ['line-items.0.name'] as any,
      shouldUseNativeValidation,
    });

    expect(result.errors).toEqual({
      'line-items': {
        root: {
          message: 'Expected to have a length of at least 2 elements (got 1)',
          ref: undefined,
        },
      },
    });
  });

  it('should report the errors of isOneOf on their fields, also when typanion quotes the names', async () => {
    const result = await typanionResolver(
      t.isObject({
        toString: t.isOneOf([t.isString(), t.isNumber()]),
        'reply-to': t.isOneOf([
          t.isObject({ 'e-mail': t.isString() }),
          t.isObject({
            'phone:home': t.isOneOf([t.isNumber(), t.isBoolean()]),
          }),
        ]),
      }) as any,
    )(
      { toString: false, 'reply-to': { 'e-mail': 1, 'phone:home': 'x' } },
      undefined,
      { fields: {}, shouldUseNativeValidation },
    );

    expect(result.errors).toEqual({
      toString: { message: 'Expected a string (got false)' },
      'reply-to': {
        'e-mail': { message: 'Expected a string (got 1)' },
        'phone:home': { message: 'Expected a number (got "x")' },
      },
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
