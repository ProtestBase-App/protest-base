jest.mock('@/hooks/useColorScheme', () => ({ useColorScheme: jest.fn().mockReturnValue('light') }));

jest.mock('@expo/vector-icons/MaterialIcons', () => {
  const React = require('react');
  return (props: any) => React.createElement('MaterialIcons', props);
});

const mockRevealFocusedInput = jest.fn();
jest.mock('@/components/FiltersSheetShell', () => ({
  useFiltersSheetKeyboard: () => ({ revealFocusedInput: mockRevealFocusedInput }),
}));

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import {
  SheetSearchMultiSelect,
  SheetSearchMultiSelectOption,
} from '@/components/SheetSearchMultiSelect';

const OPTIONS: SheetSearchMultiSelectOption[] = [
  { value: 'opt-brussels', label: 'Brussels', searchText: 'brussels 1000' },
  { value: 'opt-bruges', label: 'Bruges', searchText: 'bruges 8000', sublabel: 'West Flanders' },
  { value: 'opt-antwerp', label: 'Antwerp', searchText: 'antwerp 2000' },
];

const LABELS: Record<string, string> = {
  'opt-brussels': 'Brussels',
  'opt-bruges': 'Bruges',
  'opt-antwerp': 'Antwerp',
};

const PLACEHOLDER = 'filters.searchPlaceholder';

describe('SheetSearchMultiSelect', () => {
  const defaultProps = {
    options: OPTIONS,
    selected: [] as string[],
    onChange: jest.fn(),
    placeholder: PLACEHOLDER,
    resolveSelectedLabel: (value: string) => LABELS[value] ?? value,
    leadingIconName: 'mappin.and.ellipse' as const,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    jest.setSystemTime(new Date('2026-05-12T10:00:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function getInput() {
    return screen.getByPlaceholderText(PLACEHOLDER);
  }

  describe('Selected chips', () => {
    it('renders a chip for each selected value via resolveSelectedLabel', () => {
      render(
        <SheetSearchMultiSelect {...defaultProps} selected={['opt-brussels', 'opt-bruges']} />
      );

      expect(screen.getByText('Brussels')).toBeTruthy();
      expect(screen.getByText('Bruges')).toBeTruthy();
      expect(screen.getByLabelText('Remove Brussels')).toBeTruthy();
      expect(screen.getByLabelText('Remove Bruges')).toBeTruthy();
    });

    it('removes the value when its chip is tapped', () => {
      const onChange = jest.fn();
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          selected={['opt-brussels', 'opt-bruges']}
          onChange={onChange}
        />
      );

      fireEvent.press(screen.getByLabelText('Remove Brussels'));

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(['opt-bruges']);
    });

    it('renders no chips when nothing is selected', () => {
      render(<SheetSearchMultiSelect {...defaultProps} selected={[]} />);

      expect(screen.queryByText('Brussels')).toBeNull();
    });
  });

  describe('Search dropdown', () => {
    it('shows matching options once the query reaches minSearchLength', () => {
      render(<SheetSearchMultiSelect {...defaultProps} minSearchLength={2} />);

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'bru');

      expect(screen.getByLabelText('Brussels')).toBeTruthy();
      expect(screen.getByLabelText('Bruges')).toBeTruthy();
      expect(screen.queryByLabelText('Antwerp')).toBeNull();
    });

    it('shows no options for a query shorter than minSearchLength', () => {
      render(<SheetSearchMultiSelect {...defaultProps} minSearchLength={2} />);

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'b');

      expect(screen.queryByLabelText('Brussels')).toBeNull();
      expect(screen.queryByLabelText('Bruges')).toBeNull();
    });

    it('excludes already-selected values from the dropdown', () => {
      render(
        <SheetSearchMultiSelect {...defaultProps} selected={['opt-brussels']} minSearchLength={2} />
      );

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'bru');

      expect(screen.queryByLabelText('Brussels')).toBeNull();
      expect(screen.getByLabelText('Bruges')).toBeTruthy();
    });

    it('shows all unselected options on focus when minSearchLength is 0', () => {
      render(<SheetSearchMultiSelect {...defaultProps} minSearchLength={0} />);

      fireEvent(getInput(), 'focus');

      expect(screen.getByLabelText('Brussels')).toBeTruthy();
      expect(screen.getByLabelText('Bruges')).toBeTruthy();
      expect(screen.getByLabelText('Antwerp')).toBeTruthy();
    });

    it('does not show options before the input is focused', () => {
      render(<SheetSearchMultiSelect {...defaultProps} minSearchLength={0} />);

      expect(screen.queryByLabelText('Brussels')).toBeNull();
    });

    it('renders option sublabels in the dropdown', () => {
      render(<SheetSearchMultiSelect {...defaultProps} minSearchLength={2} />);

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'bruges');

      expect(screen.getByText('West Flanders')).toBeTruthy();
    });
  });

  describe('Selecting an option', () => {
    it('appends the value to the selection and clears the query', () => {
      const onChange = jest.fn();
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          selected={['opt-brussels']}
          onChange={onChange}
          minSearchLength={2}
        />
      );

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'ant');
      fireEvent.press(screen.getByLabelText('Antwerp'));

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(['opt-brussels', 'opt-antwerp']);
      expect(getInput().props.value).toBe('');
    });
  });

  describe('Clear query button', () => {
    it('clears the query when the clear button is pressed', () => {
      render(<SheetSearchMultiSelect {...defaultProps} minSearchLength={2} />);

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'bru');
      fireEvent.press(screen.getByLabelText('Clear search'));

      expect(getInput().props.value).toBe('');
      expect(screen.queryByLabelText('Brussels')).toBeNull();
    });
  });

  describe('Single-select mode', () => {
    it('replaces the selection instead of appending', () => {
      const onChange = jest.fn();
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          singleSelect
          selected={['opt-brussels']}
          onChange={onChange}
          minSearchLength={2}
        />
      );

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'ant');
      fireEvent.press(screen.getByLabelText('Antwerp'));

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(['opt-antwerp']);
    });

    it('still renders the chosen value as a removable chip', () => {
      render(<SheetSearchMultiSelect {...defaultProps} singleSelect selected={['opt-brussels']} />);

      expect(screen.getByText('Brussels')).toBeTruthy();
      expect(screen.getByLabelText('Remove Brussels')).toBeTruthy();
    });
  });

  describe('Max selection cap', () => {
    it('offers options while below maxSelected', () => {
      render(
        <SheetSearchMultiSelect {...defaultProps} maxSelected={2} selected={['opt-brussels']} />
      );

      fireEvent(getInput(), 'focus');

      expect(screen.getByLabelText('Bruges')).toBeTruthy();
      expect(screen.getByLabelText('Antwerp')).toBeTruthy();
    });

    it('offers no addable options once maxSelected is reached', () => {
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          maxSelected={2}
          selected={['opt-brussels', 'opt-bruges']}
        />
      );

      fireEvent(getInput(), 'focus');

      expect(screen.queryByLabelText('Antwerp')).toBeNull();
    });

    it('renders the maxSelectedHint when the cap is reached', () => {
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          maxSelected={2}
          maxSelectedHint="Max 2 reached"
          selected={['opt-brussels', 'opt-bruges']}
        />
      );

      expect(screen.getByText('Max 2 reached')).toBeTruthy();
    });

    it('does not cap single-select mode', () => {
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          singleSelect
          maxSelected={1}
          selected={['opt-brussels']}
          minSearchLength={2}
        />
      );

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'ant');

      expect(screen.getByLabelText('Antwerp')).toBeTruthy();
    });
  });

  describe('searchText fallback', () => {
    it('matches on label when option has no searchText property', () => {
      const optionsWithFallback: SheetSearchMultiSelectOption[] = [
        ...OPTIONS,
        { value: 'opt-xa', label: 'Xanadu' },
      ];

      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          options={optionsWithFallback}
          minSearchLength={1}
        />
      );

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'xan');

      expect(screen.getByLabelText('Xanadu')).toBeTruthy();
      expect(screen.queryByLabelText('Brussels')).toBeNull();
      expect(screen.queryByLabelText('Bruges')).toBeNull();
      expect(screen.queryByLabelText('Antwerp')).toBeNull();
    });
  });

  describe('filterOptions', () => {
    it('replaces the default match and keeps its order, still capped and without selected values', () => {
      const filterOptions = jest.fn((options: SheetSearchMultiSelectOption[], query: string) =>
        options.filter((option) => option.searchText?.endsWith(query)).reverse()
      );
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          selected={['opt-antwerp']}
          filterOptions={filterOptions}
          maxVisibleOptions={1}
        />
      );

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), ' 000 ');

      expect(filterOptions).toHaveBeenLastCalledWith(
        OPTIONS.filter((option) => option.value !== 'opt-antwerp'),
        '000'
      );
      expect(screen.getByLabelText('Bruges')).toBeTruthy();
      expect(screen.queryByLabelText('Brussels')).toBeNull();
    });

    it('is not asked for an empty query', () => {
      const filterOptions = jest.fn(() => []);
      render(<SheetSearchMultiSelect {...defaultProps} filterOptions={filterOptions} />);

      fireEvent(getInput(), 'focus');

      expect(filterOptions).not.toHaveBeenCalled();
      expect(screen.getByLabelText('Brussels')).toBeTruthy();
    });
  });

  describe('maxVisibleOptions slicing', () => {
    it('shows only maxVisibleOptions rows when more options match', () => {
      const manyOptions: SheetSearchMultiSelectOption[] = [
        { value: 'opt-a', label: 'Alpha' },
        { value: 'opt-b', label: 'Beta' },
        { value: 'opt-c', label: 'Gamma' },
        { value: 'opt-d', label: 'Delta' },
        { value: 'opt-e', label: 'Epsilon' },
        { value: 'opt-f', label: 'Zeta' },
      ];
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          options={manyOptions}
          minSearchLength={0}
          maxVisibleOptions={2}
        />
      );

      fireEvent(getInput(), 'focus');

      expect(screen.getByLabelText('Alpha')).toBeTruthy();
      expect(screen.getByLabelText('Beta')).toBeTruthy();
      expect(screen.queryByLabelText('Gamma')).toBeNull();
      expect(screen.queryByLabelText('Delta')).toBeNull();
      expect(screen.queryByLabelText('Epsilon')).toBeNull();
      expect(screen.queryByLabelText('Zeta')).toBeNull();
    });
  });

  describe('Blur 120 ms timeout', () => {
    it('keeps the dropdown open for <120 ms after blur', () => {
      render(<SheetSearchMultiSelect {...defaultProps} minSearchLength={0} />);

      fireEvent(getInput(), 'focus');
      expect(screen.getByLabelText('Brussels')).toBeTruthy();

      fireEvent(getInput(), 'blur');

      jest.advanceTimersByTime(119);
      expect(screen.getByLabelText('Brussels')).toBeTruthy();
    });

    it('closes the dropdown after the 120 ms timeout elapses', () => {
      render(<SheetSearchMultiSelect {...defaultProps} minSearchLength={0} />);

      fireEvent(getInput(), 'focus');
      expect(screen.getByLabelText('Brussels')).toBeTruthy();

      fireEvent(getInput(), 'blur');

      act(() => {
        jest.advanceTimersByTime(120);
      });
      expect(screen.queryByLabelText('Brussels')).toBeNull();
    });

    it('cancels the pending close when the input is re-focused within 120 ms', () => {
      render(<SheetSearchMultiSelect {...defaultProps} minSearchLength={0} />);

      fireEvent(getInput(), 'focus');
      expect(screen.getByLabelText('Brussels')).toBeTruthy();

      fireEvent(getInput(), 'blur');
      jest.advanceTimersByTime(50);

      fireEvent(getInput(), 'focus');

      jest.advanceTimersByTime(200);
      expect(screen.getByLabelText('Brussels')).toBeTruthy();
    });
  });

  describe('Hint & empty-state panel', () => {
    it('shows the min-length hint on focus when the query is below minSearchLength', () => {
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          minSearchLength={2}
          minLengthHintText="Type at least 2 characters"
        />
      );

      fireEvent(getInput(), 'focus');

      expect(screen.getByText('Type at least 2 characters')).toBeTruthy();
      expect(screen.queryByLabelText('Brussels')).toBeNull();
    });

    it('shows the no-results message when a query matches nothing', () => {
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          minSearchLength={2}
          noResultsText="No matches found"
        />
      );

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'zzz');

      expect(screen.getByText('No matches found')).toBeTruthy();
    });

    it('does not show the no-results message while matches exist', () => {
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          minSearchLength={2}
          noResultsText="No matches found"
        />
      );

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'bru');

      expect(screen.queryByText('No matches found')).toBeNull();
      expect(screen.getByLabelText('Brussels')).toBeTruthy();
    });

    it('renders no panel text when the hint/no-results copy is not provided (legacy)', () => {
      render(<SheetSearchMultiSelect {...defaultProps} minSearchLength={2} />);

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'zzz');

      expect(screen.queryByText('No matches found')).toBeNull();
      expect(screen.queryByLabelText('Brussels')).toBeNull();
    });
  });

  describe('Loading state', () => {
    it('opens the panel on a loading row while options are being fetched', () => {
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          options={[]}
          loading
          loadingText="Loading organizations…"
        />
      );

      fireEvent(getInput(), 'focus');

      expect(screen.getByText('Loading organizations…')).toBeTruthy();
    });

    it('takes precedence over the no-results message', () => {
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          options={[]}
          loading
          loadingText="Loading organizations…"
          noResultsText="No matches found"
        />
      );

      fireEvent(getInput(), 'focus');
      fireEvent.changeText(getInput(), 'zzz');

      expect(screen.getByText('Loading organizations…')).toBeTruthy();
      expect(screen.queryByText('No matches found')).toBeNull();
    });

    it('hides the loading row once options arrive', () => {
      const { rerender } = render(
        <SheetSearchMultiSelect
          {...defaultProps}
          options={[]}
          loading
          loadingText="Loading organizations…"
        />
      );

      fireEvent(getInput(), 'focus');
      expect(screen.getByText('Loading organizations…')).toBeTruthy();

      rerender(
        <SheetSearchMultiSelect
          {...defaultProps}
          loading={false}
          loadingText="Loading organizations…"
        />
      );

      expect(screen.queryByText('Loading organizations…')).toBeNull();
      expect(screen.getByLabelText('Brussels')).toBeTruthy();
    });

    it('stays closed while loading when no copy is provided (opt-in)', () => {
      render(<SheetSearchMultiSelect {...defaultProps} options={[]} loading />);

      fireEvent(getInput(), 'focus');

      expect(screen.queryByText('Loading organizations…')).toBeNull();
    });
  });

  describe('Disabled (locked) state', () => {
    it('renders the selected value but makes the input non-editable', () => {
      render(<SheetSearchMultiSelect {...defaultProps} disabled selected={['opt-brussels']} />);

      expect(screen.getByText('Brussels')).toBeTruthy();
      expect(getInput().props.editable).toBe(false);
    });

    it('does not open the dropdown on focus when disabled', () => {
      render(<SheetSearchMultiSelect {...defaultProps} disabled minSearchLength={0} />);

      fireEvent(getInput(), 'focus');

      expect(screen.queryByLabelText('Brussels')).toBeNull();
      expect(screen.queryByLabelText('Bruges')).toBeNull();
      expect(screen.queryByLabelText('Antwerp')).toBeNull();
    });

    it('marks the selected chip non-interactive (not removable) when disabled', () => {
      const onChange = jest.fn();
      render(
        <SheetSearchMultiSelect
          {...defaultProps}
          disabled
          selected={['opt-brussels']}
          onChange={onChange}
        />
      );

      const chip = screen.getByLabelText('Remove Brussels');
      expect(chip.props.accessibilityState.disabled).toBe(true);
    });
  });

  describe('onFocusChange', () => {
    it('reports focus immediately', () => {
      const onFocusChange = jest.fn();
      render(<SheetSearchMultiSelect {...defaultProps} onFocusChange={onFocusChange} />);

      fireEvent(getInput(), 'focus');

      expect(onFocusChange).toHaveBeenCalledWith(true);
    });

    it('defers the blur report until the panel tears down (120ms)', () => {
      const onFocusChange = jest.fn();
      render(<SheetSearchMultiSelect {...defaultProps} onFocusChange={onFocusChange} />);

      fireEvent(getInput(), 'focus');
      onFocusChange.mockClear();
      fireEvent(getInput(), 'blur');

      expect(onFocusChange).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(120);
      });

      expect(onFocusChange).toHaveBeenCalledWith(false);
    });

    it('does not report blur when focus returns within the row-tap window', () => {
      const onFocusChange = jest.fn();
      render(<SheetSearchMultiSelect {...defaultProps} onFocusChange={onFocusChange} />);

      fireEvent(getInput(), 'focus');
      fireEvent(getInput(), 'blur');
      onFocusChange.mockClear();
      fireEvent(getInput(), 'focus');

      act(() => {
        jest.advanceTimersByTime(120);
      });

      expect(onFocusChange).not.toHaveBeenCalledWith(false);
    });
  });

  describe('inside a filter sheet', () => {
    it('asks the sheet to reveal the input on focus', () => {
      render(<SheetSearchMultiSelect {...defaultProps} inBottomSheet />);

      fireEvent(getInput(), 'focus');

      expect(mockRevealFocusedInput).toHaveBeenCalledTimes(1);
    });
  });
});
