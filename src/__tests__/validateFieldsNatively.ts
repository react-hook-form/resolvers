import { Field, FieldError, InternalFieldName, set } from 'react-hook-form';
import { validateFieldsNatively } from '../validateFieldsNatively';

const flatObject: Record<string, FieldError> = {
  name: { type: 'st', message: 'first message' },
};

const getfields = (mockReportValidity: any, mockSetCustomValidity: any) =>
  ({
    name: {
      ref: {
        reportValidity: vi.fn(),
        setCustomValidity: vi.fn(),
      },
    },
    nd: {
      ref: {
        reportValidity: vi.fn(),
        setCustomValidity: vi.fn(),
      },
    },
    array: {
      refs: [
        {
          reportValidity: mockReportValidity,
          setCustomValidity: mockSetCustomValidity,
        },
        {
          reportValidity: mockReportValidity,
          setCustomValidity: mockSetCustomValidity,
        },
      ],
    },
  }) as any as Record<InternalFieldName, Field['_f']>;

test('validates natively fields', () => {
  const mockReportValidity = vi.fn();
  const mockSetCustomValidity = vi.fn();
  const fields = getfields(mockReportValidity, mockSetCustomValidity);

  validateFieldsNatively(flatObject, {
    fields,
    shouldUseNativeValidation: true,
  });

  expect(
    (fields.name.ref as HTMLInputElement).setCustomValidity,
  ).toHaveBeenCalledWith(flatObject.name.message);
  expect(
    (fields.name.ref as HTMLInputElement).reportValidity,
  ).toHaveBeenCalledTimes(1);

  expect(
    (fields.nd.ref as HTMLInputElement).setCustomValidity,
  ).toHaveBeenCalledWith('');
  expect(
    (fields.nd.ref as HTMLInputElement).reportValidity,
  ).toHaveBeenCalledTimes(1);

  expect(mockReportValidity).toHaveBeenCalledTimes(2);
  expect(mockSetCustomValidity).toHaveBeenCalledTimes(2);
});

test('sets the native validation message on a registered nested field', () => {
  const ref = document.createElement('input');
  const fields = {};
  set(fields, 'address.city', { name: 'address.city', ref });

  validateFieldsNatively(
    { 'address.city': { type: 'required', message: 'Enter a city' } },
    { fields, names: ['address.city'], shouldUseNativeValidation: true },
  );

  expect(ref.validationMessage).toBe('Enter a city');
});

test('uses the exact field key when names are omitted', () => {
  const ref = document.createElement('input');
  const fields = {
    address: { name: 'address', ref: document.createElement('input') },
    'address.name': { name: 'address.name', ref },
  };

  validateFieldsNatively(
    { 'address.name': { type: 'required', message: 'Enter an address name' } },
    { fields, shouldUseNativeValidation: true },
  );

  expect(ref.validationMessage).toBe('Enter an address name');
});

test('prefers the field error when its name matches the parent error message', () => {
  const ref = document.createElement('input');
  const fields = {};
  set(fields, 'contact.message', { name: 'contact.message', ref });

  validateFieldsNatively(
    {
      contact: { type: 'custom', message: 'Invalid contact' },
      'contact.message': { type: 'required', message: 'Enter a message' },
    },
    { fields, names: ['contact.message'], shouldUseNativeValidation: true },
  );

  expect(ref.validationMessage).toBe('Enter a message');
});
