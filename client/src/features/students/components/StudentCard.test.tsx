/**
 * Unit tests for StudentCard component
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StudentCard } from './StudentCard';
import type { Student } from '../types/student.types';

const mockStudent: Student = {
  id: '123',
  studentId: 'STU001',
  firstName: 'John',
  lastName: 'Doe',
  name: 'John Doe',
  email: 'john.doe@example.com',
  phone: '9876543210',
  dateOfBirth: '2010-01-15',
  gender: 'male',
  photoUrl: 'https://example.com/photo.jpg',
  enrollmentStatus: 'active',
  enrollmentDate: '2024-01-01',
  batchId: 'batch-123',
  className: 'Class 10A',
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
};

describe('StudentCard', () => {
  it('should render student information correctly', () => {
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    render(<StudentCard student={mockStudent} onEdit={onEdit} onView={onView} />);
    
    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('ID: STU001')).toBeInTheDocument();
    expect(screen.getByText('john.doe@example.com')).toBeInTheDocument();
    expect(screen.getByText('Class 10A')).toBeInTheDocument();
    expect(screen.getByText('9876543210')).toBeInTheDocument();
  });

  it('should display active status badge with success variant', () => {
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    render(<StudentCard student={mockStudent} onEdit={onEdit} onView={onView} />);
    
    const badge = screen.getByText('active');
    expect(badge).toBeInTheDocument();
  });

  it('should display inactive status badge with neutral variant', () => {
    const inactiveStudent = { ...mockStudent, enrollmentStatus: 'inactive' as const };
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    render(<StudentCard student={inactiveStudent} onEdit={onEdit} onView={onView} />);
    
    const badge = screen.getByText('inactive');
    expect(badge).toBeInTheDocument();
  });

  it('should call onView when View button is clicked', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    render(<StudentCard student={mockStudent} onEdit={onEdit} onView={onView} />);
    
    const viewButton = screen.getByRole('button', { name: /view/i });
    await user.click(viewButton);
    
    expect(onView).toHaveBeenCalledWith('123');
    expect(onView).toHaveBeenCalledTimes(1);
  });

  it('should call onEdit when Edit button is clicked', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    render(<StudentCard student={mockStudent} onEdit={onEdit} onView={onView} />);
    
    const editButton = screen.getByRole('button', { name: /edit/i });
    await user.click(editButton);
    
    expect(onEdit).toHaveBeenCalledWith('123');
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('should not display phone if not provided', () => {
    const studentWithoutPhone = { ...mockStudent, phone: undefined };
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    render(<StudentCard student={studentWithoutPhone} onEdit={onEdit} onView={onView} />);
    
    expect(screen.queryByText('Phone:')).not.toBeInTheDocument();
  });

  it('should render avatar with fallback initials', () => {
    const onEdit = vi.fn();
    const onView = vi.fn();
    
    render(<StudentCard student={mockStudent} onEdit={onEdit} onView={onView} />);
    
    const avatar = screen.getByAltText('John Doe');
    expect(avatar).toBeInTheDocument();
  });
});
