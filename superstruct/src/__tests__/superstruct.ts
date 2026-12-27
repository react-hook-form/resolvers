import { renderHook } from '@testing-library/react';
import { Resolver, SubmitHandler, useForm } from 'react-hook-form';
import * as s from 'superstruct';
import { superstructResolver } from '..';
import { fields, invalidData, schema, validData } from './__fixtures__/data';

const shouldUseNativeValidation = false;

describe('superstructResolver', () => {
  it('should return values from superstructResolver when validation pass', async () => {
    const result = await superstructResolver(schema)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return values from superstructResolver with coerced values', async () => {
    const result = await superstructResolver(
      s.object({
        id: s.coerce(s.string(), s.number(), (val) => String(val)),
      }),
      { coerce: true },
    )({ id: 1 }, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({ errors: {}, values: { id: '1' } });
  });

  it('should return a single error from superstructResolver when validation fails', async () => {
    const result = await superstructResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return the first failure of a field when several rules fail', async () => {
    const result = await superstructResolver(
      s.object({
        username: s.pattern(s.size(s.string(), 5, 10), /^[a-z]+$/),
      }),
    )({ username: 'AB' }, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors.username?.message).toBe(
      'Expected a string with a length between `5` and `10` but received one with a length of `2`',
    );
  });

  it('should return values from superstructResolver when validation pass & raw=true', async () => {
    const result = await superstructResolver(schema, undefined, { raw: true })(
      validData,
      undefined,
      {
        fields,
        shouldUseNativeValidation,
      },
    );

    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should infer and return raw input values when coercion is enabled', async () => {
    const schema = s.object({
      id: s.coerce(s.string(), s.number(), (val) => String(val)),
    });
    const resolver = superstructResolver<
      { id: number },
      unknown,
      { id: string }
    >(schema, { coerce: true }, { raw: true });
    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number }>
    >();
    const result = await resolver({ id: 1 }, undefined, {
      fields,
      shouldUseNativeValidation,
    });
    expect(result).toEqual({ errors: {}, values: { id: 1 } });
  });

  it('should infer both output types for a dynamic raw option with coercion', async () => {
    const schema = s.object({
      id: s.coerce(s.string(), s.number(), (val) => String(val)),
    });
    const makeResolver = (raw: boolean) =>
      superstructResolver<{ id: number }, unknown, { id: string }>(
        schema,
        { coerce: true },
        { raw },
      );
    expectTypeOf(makeResolver).returns.toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number } | { id: string }>
    >();
    const options = { fields, shouldUseNativeValidation };
    expect(await makeResolver(true)({ id: 1 }, undefined, options)).toEqual({
      errors: {},
      values: { id: 1 },
    });
    expect(await makeResolver(false)({ id: 1 }, undefined, options)).toEqual({
      errors: {},
      values: { id: '1' },
    });
  });

  it('should accept optional raw options with coercion', async () => {
    const schema = s.object({
      id: s.coerce(s.string(), s.number(), (val) => String(val)),
    });
    const makeResolver = (resolverOptions?: { raw?: boolean }) =>
      superstructResolver<{ id: number }, unknown, { id: string }>(
        schema,
        { coerce: true },
        resolverOptions,
      );
    expectTypeOf(makeResolver).returns.toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number } | { id: string }>
    >();

    const options = { fields, shouldUseNativeValidation };
    expect(await makeResolver()({ id: 1 }, undefined, options)).toEqual({
      errors: {},
      values: { id: '1' },
    });
    expect(await makeResolver({})({ id: 1 }, undefined, options)).toEqual({
      errors: {},
      values: { id: '1' },
    });
    expect(
      await makeResolver({ raw: true })({ id: 1 }, undefined, options),
    ).toEqual({ errors: {}, values: { id: 1 } });
    expect(
      await makeResolver({ raw: false })({ id: 1 }, undefined, options),
    ).toEqual({ errors: {}, values: { id: '1' } });
  });

  it('should preserve the coerced output type for omitted and false raw options', () => {
    const schema = s.object({
      id: s.coerce(s.string(), s.number(), (val) => String(val)),
    });
    type CoercedResolver = Resolver<{ id: number }, unknown, { id: string }>;
    expectTypeOf(
      superstructResolver<{ id: number }, unknown, { id: string }>(schema, {
        coerce: true,
      }),
    ).toEqualTypeOf<CoercedResolver>();
    expectTypeOf(
      superstructResolver<{ id: number }, unknown, { id: string }>(
        schema,
        { coerce: true },
        undefined,
      ),
    ).toEqualTypeOf<CoercedResolver>();
    expectTypeOf(
      superstructResolver<{ id: number }, unknown, { id: string }>(
        schema,
        { coerce: true },
        {},
      ),
    ).toEqualTypeOf<CoercedResolver>();
    expectTypeOf(
      superstructResolver<{ id: number }, unknown, { id: string }>(
        schema,
        { coerce: true },
        { raw: false },
      ),
    ).toEqualTypeOf<CoercedResolver>();
  });

  /**
   * Type inference tests
   */
  it('should correctly infer the output type from a superstruct schema', () => {
    const resolver = superstructResolver(s.object({ id: s.number() }));

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a superstruct schema for the handleSubmit function in useForm', () => {
    const schema = s.object({ id: s.number() });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: superstructResolver(schema, {}),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: number;
      }>
    >();
  });

  it('should correctly infer the output type from a superstruct schema with a transform for the handleSubmit function in useForm', () => {
    const schema = s.object({
      id: s.coerce(s.string(), s.number(), (val) => String(val)),
    });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        // With coerce, there is no way to infer the input type of the schema
        resolver: superstructResolver<{ id: number }, unknown, { id: string }>(
          schema,
          { coerce: true },
        ),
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
