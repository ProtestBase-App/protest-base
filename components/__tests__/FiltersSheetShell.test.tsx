jest.mock('@/hooks/useColorScheme', () => ({ useColorScheme: jest.fn().mockReturnValue('light') }));
jest.mock('@/utils/i18n', () => ({ t: jest.fn((key) => key) }));

jest.mock('@expo/vector-icons/MaterialIcons', () => {
  const React = require('react');
  return (props: any) => React.createElement('MaterialIcons', props);
});

import React from 'react';
import { Text } from 'react-native';
import { renderWithProviders, fireEvent } from '@/test-utils/render';
import { FiltersSheetShell, FiltersSheetSectionLabel } from '@/components/FiltersSheetShell';

describe('FiltersSheetShell', () => {
  const defaultProps = {
    visible: true,
    onClose: jest.fn(),
    title: 'Sheet Title',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does not present the sheet body while visible is false', () => {
    const { queryByText } = renderWithProviders(
      <FiltersSheetShell {...defaultProps} visible={false}>
        <Text>Sheet body</Text>
      </FiltersSheetShell>
    );

    expect(queryByText('Sheet Title')).toBeNull();
    expect(queryByText('Sheet body')).toBeNull();
  });

  it('does not fire onClose on first mount when never presented', () => {
    const onClose = jest.fn();
    const { queryByText } = renderWithProviders(
      <FiltersSheetShell visible={false} onClose={onClose} title="Sheet Title">
        <Text>Sheet body</Text>
      </FiltersSheetShell>
    );

    expect(onClose).not.toHaveBeenCalled();
    expect(queryByText('Sheet body')).toBeNull();
  });

  it('presents the title and children when visible is true', () => {
    const { getByText } = renderWithProviders(
      <FiltersSheetShell {...defaultProps}>
        <Text>Sheet body</Text>
      </FiltersSheetShell>
    );

    expect(getByText('Sheet Title')).toBeTruthy();
    expect(getByText('Sheet body')).toBeTruthy();
  });

  it('dismisses the sheet and funnels onClose when visible flips to false', () => {
    const onClose = jest.fn();
    const { getByText, queryByText, rerender } = renderWithProviders(
      <FiltersSheetShell {...defaultProps} onClose={onClose}>
        <Text>Sheet body</Text>
      </FiltersSheetShell>
    );

    expect(getByText('Sheet Title')).toBeTruthy();

    rerender(
      <FiltersSheetShell {...defaultProps} visible={false} onClose={onClose}>
        <Text>Sheet body</Text>
      </FiltersSheetShell>
    );

    expect(queryByText('Sheet Title')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when the close button is pressed', () => {
    const onClose = jest.fn();
    const { getByLabelText } = renderWithProviders(
      <FiltersSheetShell {...defaultProps} onClose={onClose}>
        <Text>Sheet body</Text>
      </FiltersSheetShell>
    );

    fireEvent.press(getByLabelText('common.close'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the pinned footer current without remounting it', () => {
    const mounts = jest.fn();
    function FooterProbe({ label }: { label: string }) {
      React.useEffect(() => {
        mounts();
      }, []);
      return <Text>{label}</Text>;
    }
    const renderShell = (label: string) => (
      <FiltersSheetShell {...defaultProps} footer={<FooterProbe label={label} />}>
        <Text>Sheet body</Text>
      </FiltersSheetShell>
    );
    const { getByText, queryByText, rerender } = renderWithProviders(renderShell('See 3'));

    expect(getByText('See 3')).toBeTruthy();

    rerender(renderShell('See 5'));

    expect(getByText('See 5')).toBeTruthy();
    expect(queryByText('See 3')).toBeNull();
    expect(mounts).toHaveBeenCalledTimes(1);
  });

  it('closes on the screen-reader escape gesture from the body and from the footer', () => {
    const onClose = jest.fn();
    const { getByText } = renderWithProviders(
      <FiltersSheetShell {...defaultProps} onClose={onClose} footer={<Text>Footer</Text>}>
        <Text>Sheet body</Text>
      </FiltersSheetShell>
    );

    fireEvent(getByText('Sheet body'), 'accessibilityEscape');
    fireEvent(getByText('Footer'), 'accessibilityEscape');

    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('FiltersSheetSectionLabel', () => {
  it('renders the label text', () => {
    const { getByText } = renderWithProviders(
      <FiltersSheetSectionLabel label="filters.category" />
    );

    expect(getByText('filters.category')).toBeTruthy();
  });
});
