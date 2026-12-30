import * as yup from 'yup';
import { yupResolver } from '..';

const shouldUseNativeValidation = false;

describe('yupResolver special path names', () => {
  it.each(['hasOwnProperty', 'toString'])(
    'reports a validation error for a field named "%s"',
    async (name) => {
      const schema = yup.object({ [name]: yup.string().min(1).required() });

      const result = await yupResolver(schema as any)(
        { [name]: '' } as any,
        undefined,
        { fields: {}, shouldUseNativeValidation } as any,
      );

      expect(result.errors[name]).toBeDefined();
    },
  );

  it('keeps the error at user.toString when only user is registered', async () => {
    const schema = yup.object({
      user: yup.object({ toString: yup.string().required('Required') }),
    });

    const { errors } = await yupResolver(schema)(
      { user: { toString: '' } },
      undefined,
      {
        fields: { user: { name: 'user', ref: { name: 'user' } } },
        shouldUseNativeValidation,
      },
    );

    expect(errors).toEqual({
      user: {
        toString: { type: 'required', message: 'Required', ref: undefined },
      },
    });
  });
});
