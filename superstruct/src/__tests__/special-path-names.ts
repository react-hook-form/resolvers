import * as s from 'superstruct';
import { superstructResolver } from '..';

const shouldUseNativeValidation = false;

describe('superstructResolver special path names', () => {
  it.each(['hasOwnProperty', 'toString'])(
    'reports a validation error for a field named "%s"',
    async (name) => {
      const schema = s.object({ [name]: s.size(s.string(), 5, 10) });

      const result = await superstructResolver(schema)(
        { [name]: 'AB' } as any,
        undefined,
        { fields: {}, shouldUseNativeValidation } as any,
      );

      expect(result.errors[name]).toMatchObject({ type: 'string' });
    },
  );
});
