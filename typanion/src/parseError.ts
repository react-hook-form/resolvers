/**
 * Splits a Typanion error, `<path>: <message>`, into the message and the field
 * name as react-hook-form registers it, for example `users.0.first-name`.
 *
 * Typanion builds the path from these parts:
 * - `.name` for a plain key, or a lone `.` for the validated value itself
 * - `[0]` for an array index
 * - `["first-name"]` for any other key, written as a JSON string
 * - `#2` for the second option of `isOneOf`, which isn't part of the field name
 */
export function parseError(error: string): { field: string; message: string } {
  const keys: string[] = [];
  let index = 0;

  while (index < error.length && error[index] !== ':') {
    const start = index + 1;

    if (error.startsWith('["', index)) {
      const end = findEnd(error, start + 1, '"') + 1;
      keys.push(JSON.parse(error.slice(start, end)));
      index = end + 1;
    } else if (error[index] === '[') {
      const end = findEnd(error, start, ']');
      keys.push(error.slice(start, end));
      index = end + 1;
    } else {
      const end = findEnd(error, start, '.[#:');
      if (error[index] === '.' && end > start) {
        keys.push(error.slice(start, end));
      }
      index = end;
    }
  }

  return { field: keys.join('.'), message: error.slice(index + 1).trim() };
}

// Finds the next of the given characters, skipping escaped ones such as `\"`.
function findEnd(text: string, start: number, characters: string): number {
  let index = start;
  while (index < text.length && !characters.includes(text[index])) {
    index += text[index] === '\\' ? 2 : 1;
  }
  return index;
}
