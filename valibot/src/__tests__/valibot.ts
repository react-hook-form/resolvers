import { renderHook } from '@testing-library/react';
import { SubmitHandler } from 'react-hook-form';
import { useForm } from 'react-hook-form';
import { Resolver } from 'react-hook-form';
import * as v from 'valibot';
/* eslint-disable no-console, @typescript-eslint/ban-ts-comment */
import { valibotResolver } from '..';
import {
  fields,
  invalidData,
  invalidSchemaErrorData,
  schema,
  schemaError,
  validData,
  validSchemaErrorData,
} from './__fixtures__/data';

const shouldUseNativeValidation = false;
describe('valibotResolver', () => {
  it('should return parsed values from valibotResolver with `mode: sync` when validation pass', async () => {
    vi.mock('valibot', async () => {
      const a = await vi.importActual<any>('valibot');
      return {
        __esModule: true,
        ...a,
      };
    });
    const funcSpy = vi.spyOn(v, 'safeParseAsync');

    const result = await valibotResolver(schema, undefined, {
      mode: 'sync',
    })(validData, undefined, { fields, shouldUseNativeValidation });

    expect(funcSpy).toHaveBeenCalledTimes(1);
    expect(result.errors).toEqual({});
    expect(result).toMatchSnapshot();
  });

  it('should return a single error from valibotResolver with `mode: sync` when validation fails', async () => {
    vi.mock('valibot', async () => {
      const a = await vi.importActual<any>('valibot');
      return {
        __esModule: true,
        ...a,
      };
    });
    const funcSpy = vi.spyOn(v, 'safeParseAsync');

    const result = await valibotResolver(schema, undefined, {
      mode: 'sync',
    })(invalidData, undefined, { fields, shouldUseNativeValidation });

    expect(funcSpy).toHaveBeenCalledTimes(1);
    expect(result).toMatchSnapshot();
  });

  it('should return values from valibotResolver when validation pass', async () => {
    const result = await valibotResolver(schema)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return a single error from valibotResolver when validation fails', async () => {
    const result = await valibotResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return values from valibotResolver when validation pass & raw=true', async () => {
    const result = await valibotResolver(schema, undefined, {
      raw: true,
    })(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return all the errors from valibotResolver when validation fails with `validateAllFieldCriteria` set to true', async () => {
    const result = await valibotResolver(schema)(invalidData, undefined, {
      fields,
      criteriaMode: 'all',
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return all the errors from valibotResolver when validation fails with `validateAllFieldCriteria` set to true and `mode: sync`', async () => {
    const result = await valibotResolver(schema, undefined, { mode: 'sync' })(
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

  it('should be able to validate variants without errors', async () => {
    const result = await valibotResolver(schemaError, undefined, {
      mode: 'sync',
    })(validSchemaErrorData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      errors: {},
      values: {
        type: 'a',
      },
    });
  });

  it('preserves the issues observed by a Valibot check', async () => {
    let issues: v.BaseIssue<unknown>[] | undefined;
    const emailSchema = v.pipe(
      v.object({ email: v.pipe(v.string(), v.email('Invalid email')) }),
      v.rawCheck(({ dataset }) => {
        issues = dataset.issues;
      }),
    );

    await valibotResolver(emailSchema)({ email: 'bad' }, undefined, {
      fields: {},
      criteriaMode: 'all',
      shouldUseNativeValidation,
    });

    expect(issues).toMatchObject([{ message: 'Invalid email' }]);
  });

  describe('union', () => {
    const contact = v.union([
      v.object({ type: v.literal('email'), email: v.string('Enter an email') }),
      v.object({ type: v.literal('phone'), phone: v.number('Enter a phone') }),
    ]);
    const options = { fields: {}, shouldUseNativeValidation };

    it('should return the field errors of a union at the root', async () => {
      const result = await valibotResolver(contact)(
        { type: 'phone', phone: NaN },
        undefined,
        options,
      );

      expect(result.errors).toMatchObject({
        '': { type: 'union' },
        phone: { message: 'Enter a phone', type: 'number' },
      });
    });

    it('should return the field errors of a union in a field array', async () => {
      const result = await valibotResolver(
        v.object({ contacts: v.array(contact) }),
      )(
        {
          contacts: [
            { type: 'phone', phone: 1 },
            { type: 'phone', phone: NaN },
          ],
        },
        undefined,
        options,
      );

      expect(result.errors).toMatchObject({
        contacts: [
          undefined,
          { phone: { message: 'Enter a phone', type: 'number' } },
        ],
      });
    });

    it('should return the field errors of a union inside a union', async () => {
      const schema = v.object({
        contact: v.union([
          contact,
          v.object({ type: v.literal('fax'), fax: v.number('Enter a fax') }),
        ]),
      });
      const result = await valibotResolver(schema)(
        { contact: { type: 'phone', phone: NaN } },
        undefined,
        options,
      );

      expect(result.errors).toMatchObject({
        contact: { phone: { message: 'Enter a phone', type: 'number' } },
      });
    });

    it.each(['type', 'message', 'types', 'ref'])(
      'should not overwrite the error of a union with a nested field named %s',
      async (name) => {
        const schema = v.object({
          contact: v.union(
            [
              v.object({ [name]: v.literal('email'), email: v.string() }),
              v.object({
                [name]: v.literal('phone'),
                phone: v.number('Enter a phone'),
              }),
            ],
            'Enter a contact',
          ),
        });
        const result = await valibotResolver(schema)(
          { contact: { [name]: 'phone', phone: NaN } },
          undefined,
          options,
        );

        expect(result.errors.contact).toMatchObject({
          message: 'Enter a contact',
          type: 'union',
          ref: undefined,
          phone: { message: 'Enter a phone', type: 'number' },
        });
        expect(result.errors.contact).not.toHaveProperty('types');
      },
    );

    it('should keep the message of the union for its own field', async () => {
      const schema = v.object({
        id: v.union([v.string(), v.number()], 'Enter an id'),
      });
      const result = await valibotResolver(schema)(
        // @ts-expect-error - Testing invalid input
        { id: true },
        undefined,
        options,
      );

      expect(result.errors).toMatchObject({
        id: { message: 'Enter an id', type: 'union' },
      });
    });
  });

  it('should return an object-level issue on the empty path', async () => {
    const crossFieldSchema = v.pipe(
      v.object({ password: v.string(), confirm: v.string() }),
      v.partialCheck(
        [['password'], ['confirm']],
        (input) => input.password === input.confirm,
        'The two passwords do not match.',
      ),
    );

    const result = await valibotResolver(crossFieldSchema)(
      { password: 'one', confirm: 'two' },
      undefined,
      { fields, shouldUseNativeValidation },
    );

    expect(result).toEqual({
      errors: {
        '': {
          message: 'The two passwords do not match.',
          ref: undefined,
          type: 'partial_check',
        },
      },
      values: {},
    });
  });

  it('should be able to validate variants with errors', async () => {
    const result = await valibotResolver(schemaError, undefined, {
      mode: 'sync',
    })(invalidSchemaErrorData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({
      errors: {
        type: {
          message: 'Invalid type: Expected ("a" | "b") but received "c"',
          ref: undefined,
          type: 'variant',
        },
      },
      values: {},
    });
  });

  /**
   * Type inference tests
   */
  it('should correctly infer the output type from a valibot schema', () => {
    const resolver = valibotResolver(v.object({ id: v.number() }));

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a valibot schema using a transform', () => {
    const resolver = valibotResolver(
      v.object({
        id: v.pipe(
          v.number(),
          v.transform((val) => String(val)),
        ),
      }),
    );

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: string }>
    >();
  });

  it('should correctly infer the output type from a valibot schema for the handleSubmit function in useForm', () => {
    const schema = v.object({ id: v.number() });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: valibotResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: number;
      }>
    >();
  });

  it('should correctly infer the output type from a valibot schema with a transform for the handleSubmit function in useForm', () => {
    const schema = v.object({
      id: v.pipe(
        v.number(),
        v.transform((val) => String(val)),
      ),
    });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: valibotResolver(schema),
      }),
    );

    expectTypeOf(form.watch('id')).toEqualTypeOf<number>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        id: string;
      }>
    >();
  });

  it('keeps handleSubmit typed to the transformed output when useForm is given all three generics (#773)', () => {
    const schema = v.object({
      name: v.string(),
      number: v.pipe(v.string(), v.transform(Number)),
    });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm<
        v.InferInput<typeof schema>,
        unknown,
        v.InferOutput<typeof schema>
      >({
        resolver: valibotResolver(schema),
      }),
    );

    expectTypeOf(form.watch('number')).toEqualTypeOf<string>();

    expectTypeOf(form.handleSubmit).parameter(0).toEqualTypeOf<
      SubmitHandler<{
        name: string;
        number: number;
      }>
    >();
  });
});
