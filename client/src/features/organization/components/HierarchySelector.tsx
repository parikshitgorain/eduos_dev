/**
 * HierarchySelector component
 * Cascading dropdowns for organizational hierarchy: Tenant → School → Department → Batch
 */

import { useEffect, type FC } from 'react';
import { Select } from '@/shared/components/atoms/Select';
import { useTenants, useSchools, useDepartments, useBatches } from '../hooks/useOrganization';
import type { OrganizationHierarchy } from '../types/organization.types';

interface HierarchySelectorProps {
  value: OrganizationHierarchy;
  onChange: (hierarchy: OrganizationHierarchy) => void;
  levels?: ('tenant' | 'school' | 'department' | 'batch')[];
  required?: boolean;
  disabled?: boolean;
}

export const HierarchySelector: FC<HierarchySelectorProps> = ({
  value,
  onChange,
  levels = ['tenant', 'school', 'department', 'batch'],
  required = false,
  disabled = false,
}) => {
  const { data: tenants, isLoading: tenantsLoading } = useTenants();
  const { data: schools, isLoading: schoolsLoading } = useSchools(
    levels.includes('school') && value.tenant ? value.tenant.id : undefined
  );
  const { data: departments, isLoading: departmentsLoading } = useDepartments(
    levels.includes('department') && value.school ? value.school.id : undefined
  );
  const { data: batches, isLoading: batchesLoading } = useBatches(
    levels.includes('batch') && value.department ? value.department.id : undefined
  );

  // Reset dependent selections when parent changes
  useEffect(() => {
    if (levels.includes('school') && !value.tenant) {
      onChange({ ...value, school: undefined, department: undefined, batch: undefined });
    }
  }, [value.tenant]);

  useEffect(() => {
    if (levels.includes('department') && !value.school) {
      onChange({ ...value, department: undefined, batch: undefined });
    }
  }, [value.school]);

  useEffect(() => {
    if (levels.includes('batch') && !value.department) {
      onChange({ ...value, batch: undefined });
    }
  }, [value.department]);

  const handleTenantChange = (tenantId: string) => {
    const tenant = tenants?.find(t => t.id === tenantId);
    onChange({
      tenant,
      school: undefined,
      department: undefined,
      batch: undefined,
    });
  };

  const handleSchoolChange = (schoolId: string) => {
    const school = schools?.find(s => s.id === schoolId);
    onChange({
      ...value,
      school,
      department: undefined,
      batch: undefined,
    });
  };

  const handleDepartmentChange = (departmentId: string) => {
    const department = departments?.find(d => d.id === departmentId);
    onChange({
      ...value,
      department,
      batch: undefined,
    });
  };

  const handleBatchChange = (batchId: string) => {
    const batch = batches?.find(b => b.id === batchId);
    onChange({
      ...value,
      batch,
    });
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Tenant Selector */}
      {levels.includes('tenant') && (
        <div>
          <label htmlFor="tenant-select" className="block text-sm font-medium text-gray-700 mb-1">
            Tenant {required && <span className="text-red-500">*</span>}
          </label>
          <Select
            id="tenant-select"
            value={value.tenant?.id || ''}
            onChange={(e) => handleTenantChange(e.target.value)}
            disabled={disabled || tenantsLoading}
            required={required}
            aria-label="Select tenant"
            options={[
              { value: '', label: 'Select Tenant' },
              ...(tenants?.map((tenant) => ({ value: tenant.id, label: tenant.name })) || [])
            ]}
          />
        </div>
      )}

      {/* School Selector */}
      {levels.includes('school') && (
        <div>
          <label htmlFor="school-select" className="block text-sm font-medium text-gray-700 mb-1">
            School {required && <span className="text-red-500">*</span>}
          </label>
          <Select
            id="school-select"
            value={value.school?.id || ''}
            onChange={(e) => handleSchoolChange(e.target.value)}
            disabled={disabled || schoolsLoading || (levels.includes('tenant') && !value.tenant)}
            required={required}
            aria-label="Select school"
            options={[
              { value: '', label: 'Select School' },
              ...(schools?.map((school) => ({ value: school.id, label: school.name })) || [])
            ]}
          />
        </div>
      )}

      {/* Department Selector */}
      {levels.includes('department') && (
        <div>
          <label htmlFor="department-select" className="block text-sm font-medium text-gray-700 mb-1">
            Department {required && <span className="text-red-500">*</span>}
          </label>
          <Select
            id="department-select"
            value={value.department?.id || ''}
            onChange={(e) => handleDepartmentChange(e.target.value)}
            disabled={disabled || departmentsLoading || (levels.includes('school') && !value.school)}
            required={required}
            aria-label="Select department"
            options={[
              { value: '', label: 'Select Department' },
              ...(departments?.map((department) => ({ value: department.id, label: department.name })) || [])
            ]}
          />
        </div>
      )}

      {/* Batch Selector */}
      {levels.includes('batch') && (
        <div>
          <label htmlFor="batch-select" className="block text-sm font-medium text-gray-700 mb-1">
            Batch {required && <span className="text-red-500">*</span>}
          </label>
          <Select
            id="batch-select"
            value={value.batch?.id || ''}
            onChange={(e) => handleBatchChange(e.target.value)}
            disabled={disabled || batchesLoading || (levels.includes('department') && !value.department)}
            required={required}
            aria-label="Select batch"
            options={[
              { value: '', label: 'Select Batch' },
              ...(batches?.map((batch) => ({ value: batch.id, label: `${batch.name} (${batch.academicYear})` })) || [])
            ]}
          />
        </div>
      )}
    </div>
  );
};
