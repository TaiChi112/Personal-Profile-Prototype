import { expect, test, describe } from 'bun:test';
import { render } from '@testing-library/react';
import { DocsClientBackground } from '../../../../../app/components/system/DocsClientBackground';

describe('DocsClientBackground', () => {
  test('renders null after particle background removal', () => {
    const { container } = render(<DocsClientBackground />);
    expect(container.firstChild).toBeNull();
  });
});
