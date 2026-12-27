import { ajvResolver } from '..';

const shouldUseNativeValidation = false;

describe('ajvResolver special path names', () => {
  it.each(['root', '__proto__', 'constructor', 'prototype'])(
    'keeps the object error for a reserved additional property "%s"',
    async (name) => {
      const result = await ajvResolver<Record<string, string>>({
        type: 'object',
        required: [],
        additionalProperties: false,
      })({ [name]: 'unexpected' }, undefined, {
        fields: {},
        shouldUseNativeValidation,
      });

      expect(result.errors).toEqual({
        '': {
          type: 'additionalProperties',
          message: 'must NOT have additional properties',
        },
      });
    },
  );

  it.each(['a.b', 'a[0]', "a'b", 'a"b', ''])(
    'does not interpret the additional property "%s" as a field path',
    async (name) => {
      const result = await ajvResolver<{ data: Record<string, string> }>({
        type: 'object',
        properties: {
          data: { type: 'object', required: [], additionalProperties: false },
        },
        required: ['data'],
      })({ data: { [name]: 'unexpected', other: 'unexpected' } }, undefined, {
        fields: {},
        shouldUseNativeValidation,
      });

      const error = {
        type: 'additionalProperties',
        message: 'must NOT have additional properties',
      };
      expect(result.errors).toEqual({ data: { ...error, other: error } });
    },
  );

  it.each(['hasOwnProperty', 'toString'])(
    'reports a validation error for a field named "%s"',
    async (name) => {
      const schema = {
        type: 'object',
        properties: { [name]: { type: 'string', minLength: 1 } },
        required: [name],
      } as any;

      const result = await ajvResolver(schema)(
        { [name]: '' } as any,
        undefined,
        {
          fields: {},
          shouldUseNativeValidation,
        } as any,
      );

      expect(result.errors[name]).toBeDefined();
    },
  );
});
