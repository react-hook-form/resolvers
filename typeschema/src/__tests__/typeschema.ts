import { runInNewContext } from 'node:vm';
import { renderHook } from '@testing-library/react';
import {
  Resolver,
  SubmitHandler,
  createFormControl,
  useForm,
} from 'react-hook-form';
import * as v from 'valibot';
import { z } from 'zod/v3';
import { typeschemaResolver } from '..';
import { fields, invalidData, schema, validData } from './__fixtures__/data';

const shouldUseNativeValidation = false;

vi.mock('@typeschema/main', async (importOriginal) => {
  const module: object = await importOriginal();
  return { ...module };
});

describe('typeschemaResolver', () => {
  it('should return values from typeschemaResolver when validation pass & raw=true', async () => {
    const validateSpy = vi.spyOn(schema['~standard'], 'validate');

    const result = await typeschemaResolver(schema, undefined, { raw: true })(
      validData,
      undefined,
      { fields, shouldUseNativeValidation },
    );

    expect(validateSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return parsed values from typeschemaResolver when validation pass', async () => {
    const validateSpy = vi.spyOn(schema['~standard'], 'validate');

    const result = await typeschemaResolver(schema)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(validateSpy).toHaveBeenCalledTimes(1);
    expect(result.errors).toEqual({});
    expect(result).toMatchSnapshot();
  });

  it('returns parsed values when validation returns a promise from another realm', async () => {
    const OtherPromise: PromiseConstructor = runInNewContext('Promise');
    const standard = z.object({ age: z.string().transform(Number) })[
      '~standard'
    ];
    const result = await typeschemaResolver({
      '~standard': {
        ...standard,
        validate: (input) => OtherPromise.resolve(standard.validate(input)),
      },
    })({ age: '42' }, undefined, { fields: {}, shouldUseNativeValidation });

    expect(result).toEqual({ values: { age: 42 }, errors: {} });
  });

  it('should return a single error from typeschemaResolver when validation fails', async () => {
    const result = await typeschemaResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return all the errors from typeschemaResolver when validation fails with `validateAllFieldCriteria` set to true', async () => {
    const result = await typeschemaResolver(schema)(invalidData, undefined, {
      fields,
      criteriaMode: 'all',
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return a path-less issue on the empty path and block submission', async () => {
    const crossFieldSchema = v.pipe(
      v.object({ list: v.array(v.string()), length: v.number() }),
      v.check(
        (input) => input.list.length === input.length,
        'The list does not match the length.',
      ),
    );
    const values = { list: ['one'], length: 2 };
    const resolver = typeschemaResolver(crossFieldSchema);
    const result = await resolver(values, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      errors: {
        '': {
          message: 'The list does not match the length.',
          type: '',
          ref: undefined,
        },
      },
      values: {},
    });

    const form = createFormControl({ defaultValues: values, resolver });
    form.register('list.0');
    form.register('length');

    expect(await form.trigger()).toBe(false);

    const submitHandler = vi.fn();
    const errorHandler = vi.fn();
    await form.handleSubmit(submitHandler, errorHandler)();

    expect(submitHandler).not.toHaveBeenCalled();
    expect(errorHandler).toHaveBeenCalledWith(result.errors, undefined);

    form.setValue('length', 1);
    expect(await form.trigger()).toBe(true);
    await form.handleSubmit(submitHandler)();

    expect(submitHandler).toHaveBeenCalledWith(
      { list: ['one'], length: 1 },
      undefined,
    );
  });

  it('should map issue path segments to field paths', async () => {
    // Valibot reports each path item as a `{ key }` path segment object
    const valibotSchema = v.object({
      username: v.pipe(v.string(), v.minLength(3, 'Too short')),
      like: v.array(v.object({ id: v.number('Must be a number') })),
    });

    const result = await typeschemaResolver(valibotSchema)(
      { username: 'ab', like: [{ id: 'one' }] } as any,
      undefined,
      { fields: {}, shouldUseNativeValidation },
    );

    expect(result).toEqual({
      errors: {
        username: { message: 'Too short', type: '', ref: undefined },
        like: [
          { id: { message: 'Must be a number', type: '', ref: undefined } },
        ],
      },
      values: {},
    });
  });

  it('should throw any error unrelated to TypeSchema', async () => {
    const schemaWithCustomError = schema.refine(() => {
      throw Error('custom error');
    });
    const promise = typeschemaResolver(schemaWithCustomError)(
      validData,
      undefined,
      { fields, shouldUseNativeValidation },
    );

    await expect(promise).rejects.toThrow('custom error');
  });

  /**
   * Type inference tests
   */
  it('should correctly infer the output type from a typeschema schema', () => {
    const resolver = typeschemaResolver(z.object({ id: z.number() }));

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a typeschema schema using a transform', () => {
    const resolver = typeschemaResolver(
      z.object({ id: z.number().transform((val) => String(val)) }),
    );

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: string }>
    >();
  });

  it('should correctly infer the output type from a typeschema schema when a different input type is specified', () => {
    const schema = z.object({ id: z.number() }).transform(({ id }) => {
      return { id: String(id) };
    });

    const resolver = typeschemaResolver<
      { id: number },
      any,
      z.output<typeof schema>
    >(schema);

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, any, { id: string }>
    >();
  });

  it('should correctly infer the output type from a typeschema schema for the handleSubmit function in useForm', () => {
    const schema = z.object({ id: z.number() });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: typeschemaResolver(schema),
        defaultValues: {
          id: 3,
        },
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: number;
      }>
    >();
  });

  it('should correctly infer the output type from a typeschema schema with a transform for the handleSubmit function in useForm', () => {
    const schema = z.object({ id: z.number().transform((val) => String(val)) });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: typeschemaResolver(schema),
        defaultValues: {
          id: 3,
        },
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
