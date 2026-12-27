/**
 * Turns a Typanion error path into a field name.
 *
 * Typanion starts every path with a dot, and `isOneOf` adds the number of the
 * failed branch to it: `.contact#2.email` is the field `contact.email`.
 */
export function normalizePath(path: string): string {
  return path.replace(/(#\d+)+(?=[.[]|$)/g, '').replace(/^\.+/, '');
}
