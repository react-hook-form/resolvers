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

  describe('additional properties on a nested object', () => {
    const resolve = ajvResolver<{ data: Record<string, string> }>({
      type: 'object',
      properties: {
        data: { type: 'object', required: [], additionalProperties: false },
      },
      required: ['data'],
    });
    const message = 'must NOT have additional properties';
    const error = { type: 'additionalProperties', message };

    it.each(['a.b', 'a[0]', "a'b", 'a"b', ''])(
      'does not interpret the additional property "%s" as a field path',
      async (name) => {
        const result = await resolve(
          { data: { [name]: 'unexpected', other: 'unexpected' } },
          undefined,
          { fields: {}, shouldUseNativeValidation },
        );

        expect(result.errors).toEqual({ data: { ...error, other: error } });
      },
    );

    it.each(['0', '1e2'])(
      'keeps "%s" and length errors on an object, not an array',
      async (key) => {
        for (const data of [
          { [key]: 'unexpected', length: 'unexpected' },
          { length: 'unexpected', [key]: 'unexpected' },
        ]) {
          const result = await resolve({ data }, undefined, {
            fields: {},
            shouldUseNativeValidation,
          });

          expect(result.errors).toEqual({ data: { ...error, length: error } });
        }
      },
    );

    it('keeps a numeric field error when there is no length collision', async () => {
      const result = await resolve({ data: { 0: 'unexpected' } }, undefined, {
        fields: {},
        shouldUseNativeValidation,
      });

      expect(result.errors.data?.[0]).toEqual(error);
    });

    it('handles a declared numeric field alongside an unexpected length', async () => {
      const result = await ajvResolver<{ data: { 0: number } }>({
        type: 'object',
        properties: {
          data: {
            type: 'object',
            properties: { 0: { type: 'number' } },
            required: [],
            additionalProperties: false,
          },
        },
        required: ['data'],
      })({ data: { 0: 'invalid', length: 'unexpected' } }, undefined, {
        fields: {},
        shouldUseNativeValidation,
      });

      expect(result.errors).toEqual({
        data: { type: 'type', message: 'must be number', length: error },
      });
    });

    it.each(['message', 'type', 'types', 'ref', 'root'])(
      'preserves parent metadata when "%s" conflicts in either order',
      async (name) => {
        const ref = document.createElement('input');
        for (const data of [
          { 'a.b': 'unexpected', [name]: 'unexpected' },
          { [name]: 'unexpected', 'a.b': 'unexpected' },
        ]) {
          const result = await resolve({ data }, undefined, {
            fields: { data: { name: 'data', ref } },
            criteriaMode: 'all',
            shouldUseNativeValidation,
          });

          expect(result.errors).toEqual({
            data: {
              ...error,
              ref,
              types: { additionalProperties: [message, message] },
            },
          });
        }
      },
    );

    it('keeps metadata names as fields when there is no parent error', async () => {
      const result = await resolve(
        { data: { message: 'x', type: 'x', types: 'x', ref: 'x', root: 'x' } },
        undefined,
        { fields: {}, shouldUseNativeValidation },
      );

      expect(result.errors).toEqual({
        data: {
          message: error,
          type: error,
          types: error,
          ref: error,
          root: error,
        },
      });
    });
  });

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
