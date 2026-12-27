import { normalizePath } from '../normalizePath';

describe('normalizePath', () => {
  it.each([
    // without a union
    ['.', ''],
    ['.email', 'email'],
    ['.contact.email', 'contact.email'],
    ['.phones[0].number', 'phones[0].number'],
    ['.["first-name"]', '["first-name"]'],
    // union field
    ['.contact#2', 'contact'],
    ['.contact#12.email', 'contact.email'],
    ['.contact#1["first-name"]', 'contact["first-name"]'],
    ['.phones[0]#2', 'phones[0]'],
    ['.phones#1[0]#2.number', 'phones[0].number'],
    // union inside a union
    ['.contact#1#2.email', 'contact.email'],
    // union as the whole schema
    ['.#2', ''],
    ['.#2.email', 'email'],
    ['.#1#2.email', 'email'],
    ['.#1[0]', '[0]'],
    // `#1` as a part of the field name
    ['.["item#1"]', '["item#1"]'],
    ['.["item#1#2"]#1', '["item#1#2"]'],
  ])('should turn %s into %s', (path, field) => {
    expect(normalizePath(path)).toBe(field);
  });
});
