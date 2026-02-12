import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { Table, type TableColumn } from './Table';

expect.extend(toHaveNoViolations);

interface TestData {
  id: string;
  name: string;
  email: string;
  role: string;
}

const mockData: TestData[] = [
  { id: '1', name: 'John Doe', email: 'john@example.com', role: 'Admin' },
  { id: '2', name: 'Jane Smith', email: 'jane@example.com', role: 'Teacher' },
  { id: '3', name: 'Bob Johnson', email: 'bob@example.com', role: 'Student' },
];

const mockColumns: TableColumn<TestData>[] = [
  { key: 'name', label: 'Name', sortable: true },
  { key: 'email', label: 'Email', sortable: true },
  { key: 'role', label: 'Role', sortable: false },
];

describe('Table - Accessibility Tests', () => {
  describe('ARIA table roles', () => {
    it('should have proper table role', () => {
      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const table = screen.getByRole('table');
      expect(table).toBeInTheDocument();
    });

    it('should have proper columnheader roles', () => {
      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const columnHeaders = screen.getAllByRole('columnheader');
      expect(columnHeaders).toHaveLength(3);
      expect(columnHeaders[0]).toHaveTextContent('Name');
      expect(columnHeaders[1]).toHaveTextContent('Email');
      expect(columnHeaders[2]).toHaveTextContent('Role');
    });

    it('should have proper row roles', () => {
      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const rows = screen.getAllByRole('row');
      // 1 header row + 3 data rows
      expect(rows).toHaveLength(4);
    });

    it('should have proper cell roles', () => {
      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const cells = screen.getAllByRole('cell');
      // 3 rows × 3 columns = 9 cells
      expect(cells).toHaveLength(9);
    });

    it('should have scope attribute on column headers', () => {
      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const columnHeaders = screen.getAllByRole('columnheader');
      columnHeaders.forEach((header) => {
        expect(header).toHaveAttribute('scope', 'col');
      });
    });
  });

  describe('Keyboard navigation', () => {
    it('should allow keyboard navigation to sortable column headers', async () => {
      const user = userEvent.setup();
      const onSort = vi.fn();

      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
          onSort={onSort}
        />
      );

      const sortButton = screen.getByRole('button', { name: /sort by name/i });
      
      // Tab to the button
      await user.tab();
      expect(sortButton).toHaveFocus();
    });

    it('should activate sort on Enter key', async () => {
      const user = userEvent.setup();
      const onSort = vi.fn();

      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
          onSort={onSort}
        />
      );

      const sortButton = screen.getByRole('button', { name: /sort by name/i });
      sortButton.focus();
      
      await user.keyboard('{Enter}');
      expect(onSort).toHaveBeenCalledWith('name', 'asc');
    });

    it('should activate sort on Space key', async () => {
      const user = userEvent.setup();
      const onSort = vi.fn();

      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
          onSort={onSort}
        />
      );

      const sortButton = screen.getByRole('button', { name: /sort by name/i });
      sortButton.focus();
      
      await user.keyboard(' ');
      expect(onSort).toHaveBeenCalledWith('name', 'asc');
    });

    it('should have visible focus indicators on sortable headers', async () => {
      const user = userEvent.setup();

      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const sortButton = screen.getByRole('button', { name: /sort by name/i });
      
      await user.tab();
      expect(sortButton).toHaveFocus();
      expect(sortButton).toHaveClass('focus:outline-none', 'focus:ring-2', 'focus:ring-primary-500');
    });

    it('should allow tabbing through all sortable columns', async () => {
      const user = userEvent.setup();

      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const nameButton = screen.getByRole('button', { name: /sort by name/i });
      const emailButton = screen.getByRole('button', { name: /sort by email/i });

      // Tab to first sortable column
      await user.tab();
      expect(nameButton).toHaveFocus();

      // Tab to second sortable column
      await user.tab();
      expect(emailButton).toHaveFocus();
    });
  });

  describe('Screen reader support', () => {
    it('should have descriptive aria-label on sort buttons', () => {
      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const nameButton = screen.getByRole('button', { name: /sort by name/i });
      const emailButton = screen.getByRole('button', { name: /sort by email/i });

      expect(nameButton).toHaveAttribute('aria-label', 'Sort by Name');
      expect(emailButton).toHaveAttribute('aria-label', 'Sort by Email');
    });

    it('should announce sort direction visually and semantically', async () => {
      const user = userEvent.setup();
      const onSort = vi.fn();
      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
          onSort={onSort}
        />
      );

      const sortButton = screen.getByRole('button', { name: /sort by name/i });
      
      // Initially no sort indicator (sortKey is null)
      expect(sortButton.querySelector('svg')).toBeNull();

      // Click to sort ascending
      await user.click(sortButton);
      expect(onSort).toHaveBeenCalledWith('name', 'asc');

      // Click again to sort descending
      await user.click(sortButton);
      expect(onSort).toHaveBeenCalledWith('name', 'desc');
    });

    it('should provide meaningful empty state message', () => {
      render(
        <Table
          columns={mockColumns}
          data={[]}
          keyExtractor={(item) => item.id}
          emptyMessage="No students found"
        />
      );

      expect(screen.getByText('No students found')).toBeInTheDocument();
    });

    it('should provide default empty state message', () => {
      render(
        <Table
          columns={mockColumns}
          data={[]}
          keyExtractor={(item) => item.id}
        />
      );

      expect(screen.getByText('No data available')).toBeInTheDocument();
    });

    it('should announce loading state', () => {
      const { container } = render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
          loading={true}
        />
      );

      // Loading skeleton should be visible
      const skeleton = container.querySelector('.animate-pulse');
      expect(skeleton).toBeInTheDocument();
    });
  });

  describe('WCAG 2.1 Level AA compliance', () => {
    it('should have no accessibility violations', async () => {
      const { container } = render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no accessibility violations with empty data', async () => {
      const { container } = render(
        <Table
          columns={mockColumns}
          data={[]}
          keyExtractor={(item) => item.id}
        />
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no accessibility violations in loading state', async () => {
      const { container } = render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
          loading={true}
        />
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no accessibility violations with custom render', async () => {
      const columnsWithRender: TableColumn<TestData>[] = [
        {
          key: 'name',
          label: 'Name',
          sortable: true,
          render: (item) => <strong>{item.name}</strong>,
        },
        { key: 'email', label: 'Email', sortable: true },
        { key: 'role', label: 'Role', sortable: false },
      ];

      const { container } = render(
        <Table
          columns={columnsWithRender}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('Responsive behavior', () => {
    it('should have horizontal scroll container for mobile', () => {
      const { container } = render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const scrollContainer = container.querySelector('.overflow-x-auto');
      expect(scrollContainer).toBeInTheDocument();
    });

    it('should maintain table structure on small screens', () => {
      render(
        <Table
          columns={mockColumns}
          data={mockData}
          keyExtractor={(item) => item.id}
        />
      );

      const table = screen.getByRole('table');
      expect(table).toHaveClass('min-w-full');
    });
  });
});
