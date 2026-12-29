import { isLeft } from 'fp-ts/Either';
import * as t from 'io-ts';
import errorsToRecord from '../errorsToRecord';

const assertLeft = <T>(result: t.Validation<T>) => {
  expect(isLeft(result)).toBe(true);
  if (!isLeft(result)) {
    throw new Error(
      'panic! error is not of the "left" type, should be unreachable',
    );
  }
  return result.left;
};

const FIRST_NAME_FIELD_PATH = 'firstName' as const;
const FIRST_NAME_ERROR_SHAPE = {
  message: 'expected string but got undefined',
  type: 'string',
};
describe('errorsToRecord', () => {
  it('should return a correct error for an exact intersection type error object', () => {
    // a recommended pattern from https://github.com/gcanti/io-ts/blob/master/index.md#mixing-required-and-optional-props
    const schema = t.exact(
      t.intersection([
        t.type({
          [FIRST_NAME_FIELD_PATH]: t.string,
        }),
        t.partial({
          lastName: t.string,
        }),
      ]),
    );
    const error = assertLeft(schema.decode({}));
    const record = errorsToRecord(false)(error);
    expect(record[FIRST_NAME_FIELD_PATH]).toMatchObject(FIRST_NAME_ERROR_SHAPE);
  });
  it('should return a correct error for a branded intersection', () => {
    interface Brand {
      readonly Brand: unique symbol;
    }
    const schema = t.brand(
      t.intersection([
        t.type({
          [FIRST_NAME_FIELD_PATH]: t.string,
        }),
        t.type({
          lastName: t.string,
        }),
      ]),
      (_x): _x is t.Branded<typeof _x, Brand> => true,
      'Brand',
    );
    const error = assertLeft(schema.decode({}));
    const record = errorsToRecord(false)(error);
    expect(record[FIRST_NAME_FIELD_PATH]).toMatchObject(FIRST_NAME_ERROR_SHAPE);
  });

  it('should keep the field names of strict and branded types', () => {
    interface Brand {
      readonly Brand: unique symbol;
    }
    const account = t.strict({
      username: t.string,
      address: t.strict({ city: t.string }),
    });
    const schemas = [
      account,
      t.brand(
        account,
        (_x): _x is t.Branded<typeof _x, Brand> => true,
        'Brand',
      ),
      t.intersection([account, t.partial({ nickname: t.string })]),
    ];
    for (const schema of schemas) {
      const error = assertLeft(schema.decode({ address: {} }));
      const record = errorsToRecord(false)(error);
      expect(record).toEqual({
        username: {
          message: 'expected string but got undefined',
          type: 'string',
        },
        'address.city': {
          message: 'expected string but got undefined',
          type: 'string',
        },
      });
    }
  });

  it('should not add the branch index of a readonly or recursive type', () => {
    interface Category {
      name: string;
      parent?: Category;
    }
    const category: t.Type<Category> = t.recursion('Category', () =>
      t.intersection([
        t.type({ name: t.string }),
        t.partial({ parent: category }),
      ]),
    );
    const schema = t.type({
      category,
      contact: t.readonly(
        t.union([t.type({ email: t.string }), t.type({ phone: t.string })]),
      ),
    });
    const error = assertLeft(
      schema.decode({ category: { name: 'a', parent: {} }, contact: {} }),
    );
    expect(Object.keys(errorsToRecord(false)(error)).sort()).toEqual([
      'category.parent.name',
      'contact.email',
      'contact.phone',
    ]);
  });

  it.each([false, true])(
    'should keep a field name that starts with a digit (all criteria: %s)',
    (validateAllFieldCriteria) => {
      const schema = t.type({
        '2faCode': t.string,
        list: t.array(t.type({ '1st': t.string })),
      });
      const error = assertLeft(schema.decode({ list: [{}] }));
      const record = errorsToRecord(validateAllFieldCriteria)(error);
      expect(Object.keys(record).sort()).toEqual(['2faCode', 'list[0].1st']);
    },
  );

  it('should keep the first error and list all of them in `types`', () => {
    const schema = t.type({
      age: t.number,
      id: t.union([t.string, t.number]),
    });
    const error = assertLeft(schema.decode({ age: 'a', id: true }));
    const age = { type: 'number', message: 'expected number but got "a"' };
    const id = { type: 'string', message: 'expected string but got true' };

    expect(errorsToRecord(false)(error)).toEqual({ age, id });
    expect(errorsToRecord(true)(error)).toEqual({
      age: { ...age, types: { number: age.message } },
      id: {
        ...id,
        types: { string: id.message, number: 'expected number but got true' },
      },
    });
  });
});
