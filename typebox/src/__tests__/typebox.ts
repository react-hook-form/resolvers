import { renderHook } from '@testing-library/react';
import { Resolver, SubmitHandler, useForm } from 'react-hook-form';
import { Type } from 'typebox';
import { Compile } from 'typebox/compile';
import { Locale } from 'typebox/system';
import { typeboxResolver } from '..';
import { fields, invalidData, schema, validData } from './__fixtures__/data';

const shouldUseNativeValidation = false;

describe('typeboxResolver', () => {
  it('should return a single error from typeboxResolver when validation fails', async () => {
    const result = await typeboxResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return all the errors from typeboxResolver when validation fails with `validateAllFieldCriteria` set to true', async () => {
    const result = await typeboxResolver(schema)(invalidData, undefined, {
      fields,
      criteriaMode: 'all',
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should validate with success', async () => {
    const result = await typeboxResolver(schema)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return decoded values for a schema with a codec', async () => {
    const codecSchema = Type.Object({
      id: Type.Codec(Type.Number())
        .Decode((value) => String(value))
        .Encode((value) => Number.parseInt(value)),
    });

    const result = await typeboxResolver(codecSchema)({ id: 3 }, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({ errors: {}, values: { id: '3' } });
  });

  it('should return decoded values for a compiled schema with a codec', async () => {
    const codecSchema = Type.Object({
      id: Type.Codec(Type.Number())
        .Decode((value) => String(value))
        .Encode((value) => Number.parseInt(value)),
    });

    const result = await typeboxResolver(Compile(codecSchema))(
      { id: 3 },
      undefined,
      {
        fields,
        shouldUseNativeValidation,
      },
    );

    expect(result).toEqual({ errors: {}, values: { id: '3' } });
  });

  it.each(['dependencies', 'dependentRequired'])(
    'should attach each missing property of `%s` to its own field',
    async (keyword) => {
      const schema = Type.Object({
        payments: Type.Array(
          Type.Object(
            {
              card: Type.Optional(Type.String()),
              holder: Type.Optional(Type.String()),
              cvc: Type.Optional(Type.String()),
              expiry: Type.Optional(Type.String()),
            },
            { [keyword]: { card: ['holder', 'cvc', 'expiry'] } },
          ),
        ),
      });
      const values = { payments: [{ card: '4242', holder: 'Jane' }] };
      const error = (property: string) => {
        const message = `must have properties ${property} when property card is present`;

        return { message, type: keyword, types: { [keyword]: message } };
      };

      for (const resolver of [
        typeboxResolver(schema),
        typeboxResolver(Compile(schema)),
      ]) {
        const result = await resolver(values, undefined, {
          fields: {},
          criteriaMode: 'all',
          shouldUseNativeValidation,
        });

        expect(result).toEqual({
          values: {},
          errors: {
            payments: [{ cvc: error('cvc'), expiry: error('expiry') }],
          },
        });
      }
    },
  );

  it.each(['dependencies', 'dependentRequired'])(
    'should keep different errors of `%s` that share the same message',
    async (keyword) => {
      const schema = Type.Object(
        {
          card: Type.Optional(Type.String()),
          cvc: Type.Optional(Type.String()),
          company: Type.Optional(Type.String()),
          vat: Type.Optional(Type.String()),
        },
        { [keyword]: { card: ['cvc'], company: ['vat'] } },
      );
      const error = { message: 'Required', type: keyword };

      Locale.Set(() => 'Required');
      try {
        for (const resolver of [
          typeboxResolver(schema),
          typeboxResolver(Compile(schema)),
        ]) {
          const result = await resolver(
            { card: '4242', company: 'Acme' },
            undefined,
            { fields: {}, shouldUseNativeValidation },
          );

          expect(result).toEqual({
            values: {},
            errors: { cvc: error, vat: error },
          });
        }
      } finally {
        Locale.Reset();
      }
    },
  );

  it.each(['dependencies', 'dependentRequired'])(
    'should not throw for `%s` when the parent cannot be found',
    async (keyword) => {
      const schema = Type.Object({
        'a/b': Type.Object(
          {
            card: Type.Optional(Type.String()),
            cvc: Type.Optional(Type.String()),
          },
          { [keyword]: { card: ['cvc'] } },
        ),
      });
      const values = { 'a/b': { card: '4242' } };
      const validator = Compile(schema);
      // Older TypeBox versions don't escape `/` in the instance path
      const errors = validator
        .Errors(values)
        .map((error) => ({ ...error, instancePath: '/a/b' }));
      vi.spyOn(validator, 'Errors').mockReturnValue(errors);

      const result = await typeboxResolver(validator)(values, undefined, {
        fields: {},
        shouldUseNativeValidation,
      });

      expect(result).toEqual({
        values: {},
        errors: {
          a: {
            b: {
              cvc: {
                message:
                  'must have properties cvc when property card is present',
                type: keyword,
              },
            },
          },
        },
      });
    },
  );

  /**
   * Type inference tests
   */
  it('should correctly infer the output type from a typebox schema', () => {
    const resolver = typeboxResolver(Type.Object({ id: Type.Number() }));

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a typebox schema with Compile', () => {
    const typecheck = Compile(Type.Object({ id: Type.Number() }));
    const resolver = typeboxResolver(typecheck);

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: number }>
    >();
  });

  it('should correctly infer the output type from a typebox schema with Compile and a reference', () => {
    const typecheck = Compile(
      { Name: Type.String() },
      Type.Object({ name: Type.Ref('Name') }),
    );
    const resolver = typeboxResolver(typecheck);

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ name: string }, unknown, { name: string }>
    >();
  });

  it('should correctly infer the output type from a typebox schema with Compile and a reference using a transform', () => {
    const typecheck = Compile(
      {
        Id: Type.Codec(Type.Number())
          .Decode((v) => String(v))
          .Encode((v) => Number.parseInt(v)),
      },
      Type.Object({ id: Type.Ref('Id') }),
    );
    const resolver = typeboxResolver(typecheck);

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: string }>
    >();
  });

  it('should correctly infer the output type from a typebox schema using a transform', () => {
    const resolver = typeboxResolver(
      Type.Object({
        id: Type.Codec(Type.Number())
          .Decode((v) => String(v))
          .Encode((v) => Number.parseInt(v)),
      }),
    );

    expectTypeOf(resolver).toEqualTypeOf<
      Resolver<{ id: number }, unknown, { id: string }>
    >();
  });

  it('should correctly infer the output type from a typebox schema for the handleSubmit function in useForm', () => {
    const schema = Type.Object({ id: Type.Number() });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: typeboxResolver(schema),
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

  it('should correctly infer the output type from a typebox schema with Compile for the handleSubmit function in useForm', () => {
    const typecheck = Compile(Type.Object({ id: Type.Number() }));

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: typeboxResolver(typecheck),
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

  it('should correctly infer the output type from a typebox schema with a transform for the handleSubmit function in useForm', () => {
    const schema = Type.Object({
      id: Type.Codec(Type.Number())
        .Decode((v) => String(v))
        .Encode((v) => Number.parseInt(v)),
    });

    const {
      result: { current: form },
    } = renderHook(() =>
      useForm({
        resolver: typeboxResolver(schema),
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
