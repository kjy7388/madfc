import { render } from '@testing-library/react';
import { Analytics } from '@vercel/analytics/react';
import { publicPageBeforeSend } from './analytics';
import PublicAnalytics from './PublicAnalytics';

jest.mock('@vercel/analytics/react', () => ({
  Analytics: jest.fn(() => null),
}), { virtual: true });

test('connects one Vercel Analytics component with the public page filter', () => {
  render(<PublicAnalytics />);

  expect(Analytics).toHaveBeenCalledTimes(1);
  expect(Analytics).toHaveBeenCalledWith(
    expect.objectContaining({ beforeSend: publicPageBeforeSend }),
    undefined,
  );
});
