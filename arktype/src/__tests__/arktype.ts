import { runInNewContext } from 'node:vm';
import { renderHook } from '@testing-library/react';
import { type } from 'arktype';
import { Resolver, createFormControl, useForm } from 'react-hook-form';
import { SubmitHandler } from 'react-hook-form';
import { arktypeResolver } from '..';
import { fields, invalidData, schema, validData } from './__fixtures__/data';

const shouldUseNativeValidation = false;

describe('arktypeResolver', () => {
  it('should return values from arktypeResolver when validation pass & raw=true', async () => {
    const result = await arktypeResolver(schema, undefined, {
      raw: true,
    })(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('blocks invalid raw values when validation returns a promise from another realm', async () => {
    const OtherPromise: PromiseConstructor = runInNewContext('Promise');
    const standard = schema['~standard'];
    const resolver = arktypeResolver(
      {
        '~standard': {
          ...standard,
          validate: (input) => OtherPromise.resolve(standard.validate(input)),
        },
      },
      undefined,
      { raw: true },
    );

    const result = await resolver(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result.errors.email?.message).toBeTruthy();
    expect(result.values).toEqual({});
  });

  it('should return a single error from arktypeResolver when validation fails', async () => {
    const result = await arktypeResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return an object-level issue on the empty path and block submission', async () => {
    const crossFieldSchema = type({
      password: 'string',
      confirmPassword: 'string',
    }).narrow(
      (data, ctx) =>
        data.password === data.confirmPassword ||
        ctx.mustBe('Passwords must match'),
    );
    const values = { password: 'one', confirmPassword: 'two' };

    const result = await arktypeResolver(crossFieldSchema)(values, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      errors: {
        '': {
          message:
            'must be Passwords must match (was {"password":"one","confirmPassword":"two"})',
          type: '',
        },
      },
      values: {},
    });

    const form = createFormControl({
      defaultValues: values,
      resolver: arktypeResolver(crossFieldSchema),
    });
    form.register('password');
    form.register('confirmPassword');

    expect(await form.trigger()).toBe(false);

    const submitHandler = vi.fn();
    await form.handleSubmit(submitHandler)();

    expect(submitHandler).not.toHaveBeenCalled();
  });

  /**
   * Type inference tests
   */
  it('should correctly infer the output type from a arktype schema', () => {
    const resolver = arktypeResolver(type({ id: 'number' }));

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a arktype schema using a transform', () => {
    const resolver = arktypeResolver(
      type({ id: type('string').pipe((s) => Number.parseInt(s)) }),
    );

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: string }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a arktype schema for the handleSubmit function in useForm', () => {
    const schema = type({ id: 'number' });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: arktypeResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: number;
      }>
    >();
  });

  it('should correctly infer the output type from a arktype schema with a transform for the handleSubmit function in useForm', () => {
    const schema = type({ id: type('string').pipe((s) => Number.parseInt(s)) });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: arktypeResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<string>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: number;
      }>
    >();
  });
});
