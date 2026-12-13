import { Type } from 'typebox';
import { Compile } from 'typebox/compile';
import { typeboxResolver } from '..';
import { fields, invalidData, schema, validData } from './__fixtures__/data';

const shouldUseNativeValidation = false;

describe('typeboxResolver (with compiler)', () => {
  const typecheck = Compile(schema);

  it('should return a single error from typeboxResolver when validation fails', async () => {
    const result = await typeboxResolver(typecheck)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return all the errors from typeboxResolver when validation fails with `validateAllFieldCriteria` set to true', async () => {
    const result = await typeboxResolver(typecheck)(invalidData, undefined, {
      fields,
      criteriaMode: 'all',
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should validate with success', async () => {
    const result = await typeboxResolver(typecheck)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toEqual({ errors: {}, values: validData });
    expect(result.values).toBe(validData);
  });

  it('should return the decoded values when the schema has a codec', async () => {
    const codecTypecheck = Compile(
      Type.Object({
        id: Type.Codec(Type.Number()).Decode(String).Encode(Number),
      }),
    );
    const input = { id: 3 };

    const result = await typeboxResolver(codecTypecheck)(input, undefined, {
      fields: {},
      shouldUseNativeValidation,
    });

    expect(result).toEqual({ errors: {}, values: { id: '3' } });
    expect(input).toEqual({ id: 3 });
  });
});
