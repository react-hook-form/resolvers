/* eslint-disable no-console, @typescript-eslint/ban-ts-comment */
import Nope from 'nope-validator';
import { nopeResolver } from '..';
import { fields, invalidData, schema, validData } from './__fixtures__/data';

const shouldUseNativeValidation = false;

describe('nopeResolver', () => {
  it('should return values from nopeResolver when validation pass', async () => {
    const schemaSpy = vi.spyOn(schema, 'validate');

    const result = await nopeResolver(schema)(validData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(schemaSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ errors: {}, values: validData });
  });

  it('should return a single error from nopeResolver when validation fails', async () => {
    const result = await nopeResolver(schema)(invalidData, undefined, {
      fields,
      shouldUseNativeValidation,
    });

    expect(result).toMatchSnapshot();
  });

  it('should return an object-level error on the empty path', async () => {
    const strictSchema = Nope.object()
      .shape({
        username: Nope.string().required(),
        address: Nope.object()
          .shape({ city: Nope.string() })
          .noUnknown('Unknown address key'),
      })
      .noUnknown('Unknown key');

    const result = await nopeResolver(strictSchema)(
      { username: 'alice', extra: 'x' },
      undefined,
      { fields: {}, shouldUseNativeValidation },
    );

    expect(result).toEqual({
      errors: { '': { message: 'Unknown key', ref: undefined } },
      values: {},
    });

    const nestedResult = await nopeResolver(strictSchema)(
      { username: 'alice', address: { extra: 'x' } },
      undefined,
      { fields: {}, shouldUseNativeValidation },
    );

    expect(nestedResult).toEqual({
      errors: { address: { message: 'Unknown address key', ref: undefined } },
      values: {},
    });
  });
});
