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

  it.each(['toString', 'ref'])(
    'keeps the error at user.%s when only user is registered',
    async (name) => {
      const schema = yup.object({
        user: yup.object({ [name]: yup.string().required('Required') }),
      });

      const { errors } = await yupResolver(schema)(
        { user: { [name]: '' } },
        undefined,
        {
          fields: { user: { name: 'user', ref: { name: 'user' } } },
          shouldUseNativeValidation,
        },
      );

      expect(errors).toEqual({
        user: {
          [name]: { type: 'required', message: 'Required', ref: undefined },
        },
      });
    },
  );
});
