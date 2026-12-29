import { Field, FieldError, InternalFieldName, get } from 'react-hook-form';
import { toNestErrors } from '../toNestErrors';

const flatObject: Record<string, FieldError> = {
  name: { type: 'st', message: 'first message' },
  'test.0.name': { type: 'nd', message: 'second message' },
};

const fields = {
  name: {
    ref: {
      reportValidity: vi.fn(),
      setCustomValidity: vi.fn(),
    },
  },
  unused: {
    ref: { name: 'unusedRef' },
  },
} as any as Record<InternalFieldName, Field['_f']>;

test('transforms flat object to nested object', () => {
  expect(
    toNestErrors(flatObject, { fields, shouldUseNativeValidation: false }),
  ).toMatchSnapshot();
});

test('transforms flat object to nested object and shouldUseNativeValidation: true', () => {
  expect(
    toNestErrors(flatObject, { fields, shouldUseNativeValidation: true }),
  ).toMatchSnapshot();
  expect(
    (fields.name.ref as HTMLInputElement).reportValidity,
  ).toHaveBeenCalledTimes(1);
  expect(
    (fields.name.ref as HTMLInputElement).setCustomValidity,
  ).toHaveBeenCalledTimes(1);
  expect(
    (fields.name.ref as HTMLInputElement).setCustomValidity,
  ).toHaveBeenCalledWith(flatObject.name.message);
});

test('transforms flat object to nested object with names option', () => {
  const result = toNestErrors(
    {
      username: {
        type: 'custom',
        message: 'error',
      },
    },
    {
      names: ['username', 'username.first'],
      fields: {
        username: {
          name: 'username',
          ref: { name: 'username' },
        },
      },
      shouldUseNativeValidation: false,
    },
  );

  expect(result).toEqual({
    username: {
      type: 'custom',
      message: 'error',
      ref: { name: 'username' },
    },
  });
});

test('uses the first element of `refs` as `ref` for radio/checkbox fields (#630)', () => {
  const checkboxEl = { name: 'isTosAccepted', type: 'checkbox' };

  const result = toNestErrors(
    {
      isTosAccepted: { type: 'oneOf', message: 'must accept tos' },
    },
    {
      fields: {
        // react-hook-form stores a placeholder object as `ref` for
        // radio/checkbox fields and keeps the actual DOM elements in `refs`.
        isTosAccepted: {
          name: 'isTosAccepted',
          ref: { name: 'isTosAccepted', type: 'checkbox' },
          refs: [checkboxEl],
        },
      } as any as Record<InternalFieldName, Field['_f']>,
      shouldUseNativeValidation: false,
    },
  );

  expect(result.isTosAccepted?.ref).toBe(checkboxEl);
});

test('uses the first element of `refs` for a radio group with multiple options', () => {
  const firstRadioEl = { name: 'plan', type: 'radio', value: 'basic' };
  const secondRadioEl = { name: 'plan', type: 'radio', value: 'pro' };

  const result = toNestErrors(
    { plan: { type: 'required', message: 'plan is required' } },
    {
      fields: {
        plan: {
          name: 'plan',
          ref: { name: 'plan', type: 'radio' },
          refs: [firstRadioEl, secondRadioEl],
        },
      } as any as Record<InternalFieldName, Field['_f']>,
      shouldUseNativeValidation: false,
    },
  );

  expect(result.plan?.ref).toBe(firstRadioEl);
});

test('falls back to `ref` when the field has no `refs` (non radio/checkbox fields)', () => {
  const inputEl = { name: 'username', type: 'text' };

  const result = toNestErrors(
    { username: { type: 'required', message: 'username is required' } },
    {
      fields: {
        username: { name: 'username', ref: inputEl },
      } as any as Record<InternalFieldName, Field['_f']>,
      shouldUseNativeValidation: false,
    },
  );

  expect(result.username?.ref).toBe(inputEl);
});

test('transforms flat object to nested object with root error for field array', () => {
  const result = toNestErrors(
    {
      username: { type: 'username', message: 'username is required' },
      'fieldArrayWithRootError.0.name': {
        type: 'first',
        message: 'first message',
      },
      'fieldArrayWithRootError.0.nestFieldArrayWithoutRootError.0.title': {
        type: 'title',
        message: 'title',
      },
      'fieldArrayWithRootError.0.nestFieldArrayWithRootError': {
        type: 'nested-root-title',
        message: 'nested root errors',
      },
      'fieldArrayWithRootError.0.nestFieldArrayWithRootError.0.title': {
        type: 'nestFieldArrayWithRootError-title',
        message: 'nestFieldArrayWithRootError-title',
      },
      'fieldArrayWithRootError.1.name': {
        type: 'second',
        message: 'second message',
      },
      fieldArrayWithRootError: { type: 'root-error', message: 'root message' },
      'fieldArrayWithoutRootError.0.name': {
        type: 'first',
        message: 'first message',
      },
      'fieldArrayWithoutRootError.1.name': {
        type: 'second',
        message: 'second message',
      },
    },
    {
      fields: {
        username: { name: 'username', ref: { name: 'username' } },
        fieldArrayWithRootError: {
          name: 'fieldArrayWithRootError',
          ref: { name: 'fieldArrayWithRootError' },
        },
        'fieldArrayWithRootError.0.name': {
          name: 'fieldArrayWithRootError.0.name',
          ref: { name: 'fieldArrayWithRootError.0.name' },
        },
        'fieldArrayWithRootError.0.nestFieldArrayWithoutRootError.0.title': {
          name: 'fieldArrayWithRootError.0.nestFieldArrayWithoutRootError.0.title',
          ref: {
            name: 'fieldArrayWithRootError.0.nestFieldArrayWithoutRootError.0.title',
          },
        },
        'fieldArrayWithRootError.0.nestFieldArrayWithRootError': {
          name: 'fieldArrayWithRootError.0.nestFieldArrayWithRootError',
          ref: {
            name: 'fieldArrayWithRootError.0.nestFieldArrayWithRootError',
          },
        },
        'fieldArrayWithRootError.0.nestFieldArrayWithRootError.0.title': {
          name: 'fieldArrayWithRootError.0.nestFieldArrayWithRootError.0.title',
          ref: {
            name: 'fieldArrayWithRootError.0.nestFieldArrayWithRootError.0.title',
          },
        },
        'fieldArrayWithRootError.1.name': {
          name: 'fieldArrayWithRootError.1.name',
          ref: { name: 'fieldArrayWithRootError.1.name' },
        },
        'fieldArrayWithoutRootError.0.name': {
          name: 'fieldArrayWithoutRootError.0.name',
          ref: { name: 'fieldArrayWithoutRootError.0.name' },
        },
        'fieldArrayWithoutRootError.1.name': {
          name: 'fieldArrayWithoutRootError.1.name',
          ref: { name: 'fieldArrayWithoutRootError.1.name' },
        },
      },
      names: [
        'username',
        'fieldArrayWithRootError',
        'fieldArrayWithRootError.0.name',
        'fieldArrayWithRootError.0.nestFieldArrayWithoutRootError.0.title',
        'fieldArrayWithRootError.1.name',
        'fieldArrayWithoutRootError.0.name',
        'fieldArrayWithoutRootError.1.name',
        'fieldArrayWithRootError.0.nestFieldArrayWithRootError',
        'fieldArrayWithRootError.0.nestFieldArrayWithRootError.0.title',
      ],
      shouldUseNativeValidation: false,
    },
  );

  expect(result).toEqual({
    username: {
      type: 'username',
      message: 'username is required',
      ref: { name: 'username' },
    },
    fieldArrayWithRootError: {
      '0': {
        name: {
          type: 'first',
          message: 'first message',
          ref: { name: 'fieldArrayWithRootError.0.name' },
        },
        nestFieldArrayWithoutRootError: [
          {
            title: {
              type: 'title',
              message: 'title',
              ref: {
                name: 'fieldArrayWithRootError.0.nestFieldArrayWithoutRootError.0.title',
              },
            },
          },
        ],
        nestFieldArrayWithRootError: {
          '0': {
            title: {
              type: 'nestFieldArrayWithRootError-title',
              message: 'nestFieldArrayWithRootError-title',
              ref: {
                name: 'fieldArrayWithRootError.0.nestFieldArrayWithRootError.0.title',
              },
            },
          },
          root: {
            type: 'nested-root-title',
            message: 'nested root errors',
            ref: {
              name: 'fieldArrayWithRootError.0.nestFieldArrayWithRootError',
            },
          },
        },
      },
      '1': {
        name: {
          type: 'second',
          message: 'second message',
          ref: { name: 'fieldArrayWithRootError.1.name' },
        },
      },
      root: {
        type: 'root-error',
        message: 'root message',
        ref: { name: 'fieldArrayWithRootError' },
      },
    },
    fieldArrayWithoutRootError: [
      {
        name: {
          type: 'first',
          message: 'first message',
          ref: { name: 'fieldArrayWithoutRootError.0.name' },
        },
      },
      {
        name: {
          type: 'second',
          message: 'second message',
          ref: { name: 'fieldArrayWithoutRootError.1.name' },
        },
      },
    ],
  });
});

test('ensures consistent ordering when a field array has a root error and an error in the non-first element', () => {
  const result = toNestErrors(
    {
      'fieldArrayWithRootError.1.name': {
        type: 'second',
        message: 'second message',
      },
      fieldArrayWithRootError: { type: 'root-error', message: 'root message' },
    },
    {
      fields: {
        fieldArrayWithRootError: {
          name: 'fieldArrayWithRootError',
          ref: { name: 'fieldArrayWithRootError' },
        },
        'fieldArrayWithRootError.0.name': {
          name: 'fieldArrayWithRootError.0.name',
          ref: { name: 'fieldArrayWithRootError.0.name' },
        },
        'fieldArrayWithRootError.1.name': {
          name: 'fieldArrayWithRootError.1.name',
          ref: { name: 'fieldArrayWithRootError.1.name' },
        },
      },
      names: [
        'fieldArrayWithRootError',
        'fieldArrayWithRootError.0.name',
        'fieldArrayWithRootError.1.name',
      ],
      shouldUseNativeValidation: false,
    },
  );

  expect(result).toEqual({
    fieldArrayWithRootError: {
      '1': {
        name: {
          type: 'second',
          message: 'second message',
          ref: { name: 'fieldArrayWithRootError.1.name' },
        },
      },
      root: {
        type: 'root-error',
        message: 'root message',
        ref: { name: 'fieldArrayWithRootError' },
      },
    },
  });
});

test('keeps nested field errors when an object-level error follows them', () => {
  const options = {
    fields: {
      user: {
        name: { name: 'user.name', ref: { name: 'user.name' } },
        age: { name: 'user.age', ref: { name: 'user.age' } },
      },
    } as any as Record<InternalFieldName, Field['_f']>,
    names: ['user.name', 'user.age'],
    shouldUseNativeValidation: false,
  };
  const nameError = { type: 'required', message: 'name is required' };
  const ageError = { type: 'required', message: 'age is required' };
  const userError = { type: 'custom', message: 'user is invalid' };

  const childrenFirst = toNestErrors(
    {
      'user.name': { ...nameError },
      'user.age': { ...ageError },
      user: { ...userError },
    },
    options,
  );
  const parentFirst = toNestErrors(
    {
      user: { ...userError },
      'user.name': { ...nameError },
      'user.age': { ...ageError },
    },
    options,
  );

  expect(childrenFirst).toEqual({
    user: {
      ...userError,
      ref: undefined,
      name: { ...nameError, ref: { name: 'user.name' } },
      age: { ...ageError, ref: { name: 'user.age' } },
    },
  });
  expect(childrenFirst).toEqual(parentFirst);
});

test.each([
  ['message', { message: 'user is invalid' }],
  ['types', { types: { custom: 'user is invalid', min: 'too short' } }],
  ['ref', {}],
])(
  'keeps a child field error called "%s" in either error order',
  (name, metadata) => {
    const userRef = { name: 'user' };
    const childRef = { name: `user.${name}` };
    const options = {
      fields: {
        user: {
          ref: userRef,
          [name]: { name: `user.${name}`, ref: childRef },
        },
      } as any as Record<InternalFieldName, Field['_f']>,
      names: ['user', `user.${name}`],
      shouldUseNativeValidation: false,
    };
    const parentError = { type: 'custom', ...metadata };
    const childError = { type: 'required', message: 'child is required' };

    const parentFirst = toNestErrors(
      {
        user: { ...parentError },
        [`user.${name}`]: { ...childError },
      },
      options,
    );
    const childFirst = toNestErrors(
      {
        [`user.${name}`]: { ...childError },
        user: { ...parentError },
      },
      options,
    );

    expect(childFirst).toEqual(parentFirst);
    expect((childFirst as any).user[name]).toEqual({
      ...childError,
      ref: childRef,
    });
  },
);

test.each([
  ['items[0]', 'items[0].name'],
  ['account', 'account.2faCode'],
  ['user["profile"]', 'user["profile"].name'],
])(
  'keeps nested errors when "%s" is reported after "%s"',
  (parentPath, childPath) => {
    const childError = { type: 'required', message: 'name is required' };
    const parentError = { type: 'custom', message: 'invalid' };

    const result = toNestErrors(
      {
        [childPath]: { ...childError },
        [parentPath]: { ...parentError },
      },
      { fields: {}, shouldUseNativeValidation: false },
    );

    expect(get(result, childPath)).toEqual({
      ...childError,
      ref: undefined,
    });
    expect(get(result, parentPath)).toMatchObject(parentError);
  },
);

test('distinguishes array indices from field names starting with digits', () => {
  const result = toNestErrors(
    {
      accounts: { type: 'min' },
      'accounts.12': { type: 'custom' },
    },
    {
      fields: {},
      names: ['accounts.12.2faCode'],
      shouldUseNativeValidation: false,
    },
  );

  expect(get(result, 'accounts.root.type')).toBe('min');
  expect(get(result, 'accounts.12.type')).toBe('custom');
});

test('does not throw SyntaxError for field names containing regex metacharacters', () => {
  expect(() =>
    toNestErrors(
      { 'foo(bar': { type: 'custom', message: 'err' } },
      {
        names: ['foo(bar', 'foo(bar.0'],
        fields: { 'foo(bar': { name: 'foo(bar', ref: { name: 'foo(bar' } } },
        shouldUseNativeValidation: false,
      },
    ),
  ).not.toThrow();
});

test('preserves nested field array errors when the error path uses bracket notation (#875)', () => {
  const result = toNestErrors(
    {
      'scenarios[0].rows': { type: 'root-error', message: 'rows required' },
      'scenarios[0].rows[0].values': {
        type: 'required',
        message: 'value required',
      },
    },
    {
      // Mirrors react-hook-form's real `_fields`, which is a genuine nested
      // tree (unlike the flat dot-keyed mocks used elsewhere in this file),
      // so that `get()` resolves bracket-notation paths the same way it
      // would in production.
      fields: {
        scenarios: {
          0: {
            rows: Object.assign(
              {
                name: 'scenarios.0.rows',
                ref: { name: 'scenarios.0.rows' },
              },
              {
                0: {
                  values: {
                    name: 'scenarios.0.rows.0.values',
                    ref: { name: 'scenarios.0.rows.0.values' },
                  },
                },
              },
            ),
          },
        },
      } as any as Record<InternalFieldName, Field['_f']>,
      names: [
        'scenarios.0.rows',
        'scenarios.0.rows.0.values',
        'scenarios.0.rows.1.values',
      ],
      shouldUseNativeValidation: false,
    },
  );

  expect(result).toEqual({
    scenarios: [
      {
        rows: {
          '0': {
            values: {
              type: 'required',
              message: 'value required',
              ref: { name: 'scenarios.0.rows.0.values' },
            },
          },
          root: {
            type: 'root-error',
            message: 'rows required',
            ref: { name: 'scenarios.0.rows' },
          },
        },
      },
    ],
  });
});

test('should correctly validate object with special characters', () => {
  const result = toNestErrors(
    { '[array-2]': { type: 'string', message: 'string is required' } },
    {
      names: ['[array-2]'],
      fields: {
        '[array-2]': { name: '[array-2]', ref: { name: '[array-2]' } },
      },
      shouldUseNativeValidation: false,
    },
  );

  expect(result).toEqual({
    'array-2': {
      type: 'string',
      message: 'string is required',
      ref: { name: '[array-2]' },
    },
  });
});

test('does not rescan every field name for each error in a large field array', () => {
  const rows = 300;
  const names: InternalFieldName[] = [];
  const errors: Record<string, FieldError> = {};
  for (let i = 0; i < rows; i++) {
    names.push(`items.${i}.name`);
    errors[`items.${i}.name`] = { type: 'required', message: 'required' };
  }
  errors.items = { type: 'min', message: 'too many items' };

  const replace = vi.spyOn(String.prototype, 'replace');
  const result = toNestErrors(errors, {
    names: ['items', ...names],
    fields: {},
    shouldUseNativeValidation: false,
  });
  const replaceCalls = replace.mock.calls.length;
  replace.mockRestore();

  expect(result.items?.root).toEqual({
    type: 'min',
    message: 'too many items',
    ref: undefined,
  });
  expect((result.items as any)[rows - 1].name.message).toBe('required');
  // Linear in the number of names and errors: rescanning every name for
  // every error would take about 2 * rows * rows (180,000) calls here.
  expect(replaceCalls).toBeLessThan(20 * rows);
});

test('adds field refs without mutating a shared resolver error', () => {
  const error = Object.freeze({ type: 'required', message: 'Required' });
  const first = { name: 'first' };
  const second = { name: 'second' };

  const result = toNestErrors(
    { first: error, second: error },
    {
      fields: {
        first: { name: 'first', ref: first },
        second: { name: 'second', ref: second },
      },
      shouldUseNativeValidation: false,
    },
  );

  expect(result.first).toEqual({ ...error, ref: first });
  expect(result.second).toEqual({ ...error, ref: second });
  expect(error).not.toHaveProperty('ref');
});
