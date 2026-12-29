import { renderHook } from '@testing-library/react';
import vine, { SimpleErrorReporter } from '@vinejs/vine';
import { Resolver, useForm } from 'react-hook-form';
import { SubmitHandler } from 'react-hook-form';
import { vineResolver } from '..';
import { fields, invalidData, schema, validData } from './__fixtures__/data';

const shouldUseNativeValidation = false;

describe('vineResolver', () => {
  it('should return values from vineResolver when validation pass', async () => {
    const schemaSpy = vi.spyOn(schema, 'validate');

    const result = await vineResolver(schema)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(schemaSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('preserves the errors collected by the Vine reporter', async () => {
    const reporter = new SimpleErrorReporter();
    const result = await vineResolver(schema, {
      errorReporter: () => reporter,
    })(invalidData, undefined, { fields, shouldUseNativeValidation });

    expect(reporter.errors).toContainEqual(
      expect.objectContaining({
        field: 'username',
        message: result.errors.username?.message,
      }),
    );
  });

  it('keeps each message intact when the same rule fails twice', async () => {
    const validator = vine.create({
      code: vine.string().bail(false).regex(/[A-Z]/).regex(/\d/),
    });
    const result = await vineResolver(validator)({ code: 'abc' }, undefined, {
      fields: {},
      criteriaMode: 'all',
      shouldUseNativeValidation,
    });

    const error = result.errors.code;
    expect(error?.types?.regex).toEqual([error?.message, error?.message]);
  });

  it('should return a single error from vineResolver when validation fails', async () => {
    const result = await vineResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return all the errors from vineResolver when validation fails with `validateAllFieldCriteria` set to true', async () => {
    const result = await vineResolver(schema)(invalidData, undefined, {
      fields,
      criteriaMode: 'all',
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return values from vineResolver when validation pass & raw=true', async () => {
    const schemaSpy = vi.spyOn(schema, 'validate');

    const result = await vineResolver(schema, undefined, { raw: true })(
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

  /**
   * Type inference tests
   */
  it('should correctly infer the output type from a vine schema', () => {
    const schema = vine.create({ id: vine.number() });
    const resolver = vineResolver(schema);

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number | string }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a vine schema using a transform', () => {
    const schema = vine.create({
      id: vine
        .number()
        .decimal([2, 4])
        .transform<string>((val: unknown) => String(val)),
    });
    const resolver = vineResolver(schema);

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number | string }, unknown, { id: string }>
    >();
  });

  it('should correctly infer the output type from a vine schema for the handleSubmit function in useForm', () => {
    const schema = vine.create({ id: vine.number() });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: vineResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number | string>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: number;
      }>
    >();
  });

  it('should correctly infer the output type from a vine schema with a transform for the handleSubmit function in useForm', () => {
    const schema = vine.create({
      id: vine.number().transform<string>((val: unknown) => String(val)),
    });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: vineResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<string | number>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: string;
      }>
    >();
  });
});
