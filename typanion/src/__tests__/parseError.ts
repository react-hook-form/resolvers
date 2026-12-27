import { parseError } from '../parseError';

describe('parseError', () => {
  it.each([
    // plain keys and array indexes
    ['.', ''],
    ['.email', 'email'],
    ['.user.email', 'user.email'],
    ['.[0]', '0'],
    ['.phones[10].number', 'phones.10.number'],
    // quoted keys
    ['.["first-name"]', 'first-name'],
    ['.user["first-name"].value', 'user.first-name.value'],
    ['.["line-items"][0]["unit-price"]', 'line-items.0.unit-price'],
    ['.["1st"]["2nd"]', '1st.2nd'],
    ['.["say \\"hi\\""].x', 'say "hi".x'],
    ['.["back\\\\"].x', 'back\\.x'],
    // options of `isOneOf`
    ['.#1', ''],
    ['.#2.email', 'email'],
    ['.contact#12', 'contact'],
    ['.contact#1#2.email', 'contact.email'],
    ['.phones#1[0]#2.number', 'phones.0.number'],
    // both
    ['.#1["first-name"]', 'first-name'],
    ['.["line-items"]#2[0]#1["unit-price"]#3', 'line-items.0.unit-price'],
    // characters of the path syntax inside a quoted key
    ['.["item#1"]#2', 'item#1'],
    ['.["ratio 16:9"]', 'ratio 16:9'],
    ['.["a]: b"]#1.c', 'a]: b.c'],
  ])('should read the path %s as the field "%s"', (path, field) => {
    expect(parseError(`${path}: Expected a string (got ".a: #1")`)).toEqual({
      field,
      message: 'Expected a string (got ".a: #1")',
    });
  });

  it('should read an error without a path separator', () => {
    expect(parseError('.email')).toEqual({ field: 'email', message: '' });
  });
});
