/**
 * Accessibility tests for StudentTable component
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe, toHaveNoViolations } from 'jest-axe';
import { StudentTable } from './StudentTable';
import type { Student } from '../types/student.types';

expect.extend(toHaveNoViolations);

const mockStudents: Student[] = [
  {
    id: '1',
    studentId: 'STU001',
    firstName: 'John',
    lastName: 'Doe',
    name: 'John Doe',
    email: 'john@example.com',
    dateOfBirth: '2010-01-15',
    gender: 'male',
    enrollmentStatus: 'active',
    enrollmentDate: '2024-01-01',
    batchId: 'batch-1',
    className: 'Class 10A',
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  },
  {
    id: '2',
    studentId: 'STU002',
    firstName: 'Jane',
    lastName: 'Smith',
    name: 'Jane Smith',
    email: 'jane@example.com',
    dateOfBirth: '2011-05-20',
    gender: 'female',
    enrollmentStatus: 'inactive',
    enrollmentDate: '2024-01-01',
    batchId: 'batch-1',
    className: 'Class 9B',
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  },
];

describe('StudentTable - Accessibility', () => {
  it('should have no accessibility violations', async () => {
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    const { container } = render(
      <StudentTable students={mockStudents} onEdit={onEdit} onView={onView} />
    );
    
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('should have proper ARIA table roles', () => {
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    render(<StudentTable students={mockStudents} onEdit={onEdit} onView={onView} />);
    
    const table = screen.getByRole('table');
    expect(table).toBeInTheDocument();
    
    const columnHeaders = screen.getAllByRole('columnheader');
    expect(columnHeaders.length).toBeGreaterThan(0);
    
    const rows = screen.getAllByRole('row');
    expect(rows.length).toBeGreaterThan(0);
  });

  it('should support keyboard navigation for sortable columns', () => {
    const onEdit = vi.fn();
    const onView = vi.fn();
    const onSort = vi.fn();
    
    render(
      <StudentTable 
        students={mockStudents} 
        onEdit={onEdit} 
        onView={onView}
        onSort={onSort}
      />
    );
    
    const sortButtons = screen.getAllByRole('button', { name: /sort by/i });
    expect(sortButtons.length).toBeGreaterThan(0);
    
    sortButtons.forEach(button => {
      expect(button).toHaveAttribute('aria-label');
    });
  });

  it('should render action buttons with accessible labels', () => {
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    render(<StudentTable students={mockStudents} onEdit={onEdit} onView={onView} />);
    
    const viewButtons = screen.getAllByRole('button', { name: /view/i });
    const editButtons = screen.getAllByRole('button', { name: /edit/i });
    
    expect(viewButtons.length).toBe(mockStudents.length);
    expect(editButtons.length).toBe(mockStudents.length);
  });

  it('should display empty message when no students', () => {
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    render(<StudentTable students={[]} onEdit={onEdit} onView={onView} />);
    
    expect(screen.getByText('No students found')).toBeInTheDocument();
  });

  it('should display loading state', () => {
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    const { container } = render(
      <StudentTable students={[]} onEdit={onEdit} onView={onView} loading={true} />
    );
    
    // Loading skeleton should be present
    const loadingElement = container.querySelector('.animate-pulse');
    expect(loadingElement).toBeInTheDocument();
  });
});
